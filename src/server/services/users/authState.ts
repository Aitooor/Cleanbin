import bcrypt from 'bcryptjs';
import type { UserStatus } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import { getDb } from '../../db/index.js';
import {
  type AccountAuthState,
  type AuthenticatedUser,
  BCRYPT_ROUNDS,
  isEnvAdmin,
  safeEqualStrings,
  SETUP_PASSWORD_MIN_LENGTH,
  UserNotFoundError,
  type UserRow,
  UserValidationError,
} from './model.js';

export async function verifyUserCredentials(email: string, password: string): Promise<AuthenticatedUser | null> {
  const envEmail = process.env.ADMIN_EMAIL?.trim();
  const envPassword = process.env.ADMIN_PASSWORD;
  const normalized = normalizeEmail(email);
  const db = await getDb();

  if (envEmail && envPassword && normalized === normalizeEmail(envEmail)) {
    if (safeEqualStrings(password, envPassword)) return { email: normalizeEmail(envEmail), role: 'admin' };
    const envRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (envRow?.password_hash && (await bcrypt.compare(password, envRow.password_hash).catch(() => false))) {
      return { email: normalizeEmail(envEmail), role: 'admin' };
    }
    return null;
  }

  const row = await db.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
  if (!row?.password_hash) return null;
  if (!(await bcrypt.compare(password, row.password_hash).catch(() => false))) return null;
  return { email: row.email, role: row.role === 'admin' ? 'admin' : 'user' };
}

export async function getPermanentDeleteLimit(email: string): Promise<number> {
  const normalized = normalizeEmail(email);
  if (isEnvAdmin(normalized)) return Number.POSITIVE_INFINITY;
  const row = await (await getDb()).queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
  if (!row) return 0;
  return row.role === 'admin' ? Number.POSITIVE_INFINITY : Number(row.permanent_delete_limit ?? 0);
}

export async function getAccountState(email: string): Promise<AccountAuthState | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const row = await (await getDb()).queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
  if (isEnvAdmin(normalized)) {
    return { email: normalized, role: 'admin', status: 'active', totpEnabled: !!row?.totp_enabled_at, invitePending: false };
  }
  if (!row) return null;
  const status: UserStatus = row.status === 'invited' ? 'invited' : 'active';
  return { email: row.email, role: row.role === 'admin' ? 'admin' : 'user', status, totpEnabled: !!row.totp_enabled_at, invitePending: status === 'invited' };
}

export async function hasStoredPassword(email: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const row = await (await getDb()).queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE email = ?', [normalized]);
  return Boolean(row?.password_hash);
}

export async function setUserPassword(email: string, password: string): Promise<void> {
  if (typeof password !== 'string' || password.length < SETUP_PASSWORD_MIN_LENGTH) {
    throw new UserValidationError(`Password must be at least ${SETUP_PASSWORD_MIN_LENGTH} characters`);
  }
  const res = await (await getDb()).execute('UPDATE users SET password_hash = ? WHERE email = ?', [await bcrypt.hash(password, BCRYPT_ROUNDS), normalizeEmail(email)]);
  if (res.changes === 0) throw new UserNotFoundError('User not found');
}
