import crypto from 'node:crypto';
import type { UserRole, UserStatus } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import type { SqlAdapter } from '../../db/adapter.js';

export const BCRYPT_ROUNDS = 10;
export const PASSWORD_MIN_LENGTH = 8;
export const SETUP_PASSWORD_MIN_LENGTH = 10;

export interface UserRow {
  email: string;
  password_hash: string;
  role: string;
  permanent_delete_limit: number;
  created_at: string;
  status: string;
  totp_secret: string | null;
  totp_enabled_at: string | null;
  last_totp_step: number | string | null;
  invite_token_hash: string | null;
  invite_expires_at: string | null;
}

export interface PublicUser {
  email: string;
  role: UserRole;
  permanentDeleteLimit: number;
  createdAt: string;
  status: UserStatus;
  totpEnabled: boolean;
  invitePending: boolean;
  immutable?: boolean;
}

export interface CreateUserInput { email: string; password?: string; role: UserRole; permanentDeleteLimit: number; requireInviteVerification?: boolean; }
export interface CreateUserResult { user: PublicUser; inviteToken: string | null; }
export interface UpdateUserPatch { role?: UserRole; permanentDeleteLimit?: number; password?: string; }
export interface AuthenticatedUser { email: string; role: UserRole; }
export interface AccountAuthState { email: string; role: UserRole; status: UserStatus; totpEnabled: boolean; invitePending: boolean; }

export class UserValidationError extends Error {}
export class UserExistsError extends Error {}
export class UserNotFoundError extends Error {}
export class ImmutableUserError extends Error {}

export function safeEqualStrings(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function isEnvAdmin(email: string): boolean {
  const envEmail = process.env.ADMIN_EMAIL?.trim();
  return !!envEmail && normalizeEmail(envEmail) === normalizeEmail(email);
}

export function rowToPublicUser(row: UserRow): PublicUser {
  const status: UserStatus = row.status === 'invited' ? 'invited' : 'active';
  return {
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'user',
    permanentDeleteLimit: Number(row.permanent_delete_limit ?? 0),
    createdAt: row.created_at,
    status,
    totpEnabled: !!row.totp_enabled_at,
    invitePending: status === 'invited',
  };
}

export function envAdminPublicUser(totpEnabled: boolean): PublicUser {
  return {
    email: process.env.ADMIN_EMAIL?.trim() || '',
    role: 'admin',
    permanentDeleteLimit: 0,
    createdAt: new Date(0).toISOString(),
    status: 'active',
    totpEnabled,
    invitePending: false,
    immutable: true,
  };
}

export async function ensureEnvAdminRecord(tx: SqlAdapter, normalizedEmail: string): Promise<UserRow | null> {
  const existing = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
  if (existing || !isEnvAdmin(normalizedEmail)) return existing;
  await tx.execute(
    "INSERT INTO users (email, password_hash, role, permanent_delete_limit, created_at, status, totp_secret, totp_enabled_at, last_totp_step, invite_token_hash, invite_expires_at) VALUES (?, '', 'admin', 0, ?, 'active', NULL, NULL, NULL, NULL, NULL)",
    [normalizedEmail, new Date().toISOString()]
  );
  return tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
}
