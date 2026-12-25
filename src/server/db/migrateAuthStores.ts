import path from 'node:path';
import bcrypt from 'bcryptjs';
import { normalizeEmail } from '../../shared/validation.js';
import type { SqlAdapter } from './adapter.js';
import { readJsonFileOrNull } from './migrateMeta.js';

const BCRYPT_ROUNDS = 10;
const isBcryptHash = (v: string) => /^\$2[aby]?\$\d{2}\$/.test(v);

export async function migrateUsersJson(adapter: SqlAdapter, dataDir: string): Promise<void> {
  const usersJson = await readJsonFileOrNull(path.join(dataDir, 'users.json'));
  const adminsJson = usersJson === null ? await readJsonFileOrNull(path.join(dataDir, 'admins.json')) : null;
  const entries = (Array.isArray(usersJson) ? usersJson : Array.isArray(adminsJson) ? adminsJson : []) as Record<string, unknown>[];
  if (entries.length === 0) return;

  await adapter.transaction(async (tx) => {
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const email = typeof entry.email === 'string' ? normalizeEmail(entry.email) : '';
      if (!email || (await tx.queryOne('SELECT email FROM users WHERE email = ?', [email]))) continue;
      let passwordHash = typeof entry.passwordHash === 'string' ? entry.passwordHash : '';
      if (!passwordHash && typeof entry.password === 'string' && entry.password) {
        passwordHash = isBcryptHash(entry.password) ? entry.password : await bcrypt.hash(entry.password, BCRYPT_ROUNDS);
      }
      const rawLimit = Number(entry.permanentDeleteLimit);
      await tx.execute(
        `INSERT INTO users (email, password_hash, role, permanent_delete_limit, created_at, status, totp_secret, totp_enabled_at, last_totp_step, invite_token_hash, invite_expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [email, passwordHash, entry.role === 'admin' || usersJson === null ? 'admin' : 'user', Number.isInteger(rawLimit) && rawLimit >= 0 ? rawLimit : 0, typeof entry.createdAt === 'string' && entry.createdAt ? entry.createdAt : new Date().toISOString(), entry.status === 'invited' ? 'invited' : 'active', typeof entry.totpSecret === 'string' && entry.totpSecret ? entry.totpSecret : null, typeof entry.totpEnabledAt === 'string' && entry.totpEnabledAt ? entry.totpEnabledAt : null, typeof entry.inviteTokenHash === 'string' && entry.inviteTokenHash ? entry.inviteTokenHash : null, typeof entry.inviteExpiresAt === 'string' && entry.inviteExpiresAt ? entry.inviteExpiresAt : null]
      );
    }
  });
}

export async function migrateSessionsJson(adapter: SqlAdapter, dataDir: string): Promise<void> {
  const parsed = await readJsonFileOrNull(path.join(dataDir, 'sessions.json'));
  if (!Array.isArray(parsed) || parsed.length === 0) return;

  await adapter.transaction(async (tx) => {
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const id = typeof r.id === 'string' ? r.id : '';
      const email = typeof r.email === 'string' ? normalizeEmail(r.email) : '';
      if (!id || !email || (await tx.queryOne('SELECT id FROM sessions WHERE id = ?', [id]))) continue;
      const createdAt = typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString();
      await tx.execute(
        'INSERT INTO sessions (id, email, role, user_agent, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, email, r.role === 'admin' ? 'admin' : 'user', typeof r.userAgent === 'string' ? r.userAgent.slice(0, 500) : '', createdAt, typeof r.lastSeenAt === 'string' ? r.lastSeenAt : createdAt, typeof r.revokedAt === 'string' ? r.revokedAt : null]
      );
    }
  });
}

export async function migratePasskeysJson(adapter: SqlAdapter, dataDir: string): Promise<void> {
  const parsed = await readJsonFileOrNull(path.join(dataDir, 'passkeys.json'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const obj = parsed as Record<string, unknown>;
  const candidates: Array<[string, unknown]> = 'passkey' in obj && obj.passkey ? [['', obj.passkey]] : Object.entries(obj);
  if (candidates.length === 0) return;
  const defaultRp = (process.env.PASSKEY_LEGACY_RP_ID || process.env.PASSKEY_RP_ID || (process.env.APP_URL ? new URL(process.env.APP_URL).hostname : '') || 'localhost').trim().toLowerCase();

  await adapter.transaction(async (tx) => {
    for (const [fallbackKey, value] of candidates) {
      if (!value || typeof value !== 'object') continue;
      const rec = value as Record<string, unknown>;
      const email = normalizeEmail(typeof rec.email === 'string' && rec.email ? rec.email : fallbackKey);
      const credId = typeof rec.credentialID === 'string' ? rec.credentialID : '';
      const pubKey = typeof rec.credentialPublicKey === 'string' ? rec.credentialPublicKey : '';
      const rpId = typeof rec.rpID === 'string' && rec.rpID.trim() ? rec.rpID.trim().toLowerCase() : defaultRp;
      if (!email || !credId || !pubKey || (await tx.queryOne('SELECT email FROM passkeys WHERE email = ? AND rp_id = ?', [email, rpId]))) continue;
      await tx.execute(
        'INSERT INTO passkeys (email, rp_id, credential_id, credential_public_key, counter, transports, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [email, rpId, credId, pubKey, typeof rec.counter === 'number' && Number.isFinite(rec.counter) ? rec.counter : 0, Array.isArray(rec.transports) ? JSON.stringify(rec.transports) : '[]', typeof rec.userID === 'string' ? rec.userID : email, typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString()]
      );
    }
  });
}
