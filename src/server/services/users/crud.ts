import bcrypt from 'bcryptjs';
import type { UserStatus } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import { getDb } from '../../db/index.js';
import { generateInviteToken } from '../invites.js';
import {
  BCRYPT_ROUNDS,
  type CreateUserInput,
  type CreateUserResult,
  envAdminPublicUser,
  ImmutableUserError,
  isEnvAdmin,
  PASSWORD_MIN_LENGTH,
  type PublicUser,
  rowToPublicUser,
  type UpdateUserPatch,
  UserExistsError,
  UserNotFoundError,
  type UserRow,
  UserValidationError,
} from './model.js';

export async function listUsers(): Promise<PublicUser[]> {
  const rows = await (await getDb()).query<UserRow>('SELECT * FROM users ORDER BY created_at ASC');
  const envEmail = process.env.ADMIN_EMAIL?.trim();
  const envNorm = envEmail ? normalizeEmail(envEmail) : '';
  const list = rows.filter((r) => !(envNorm && r.email === envNorm)).map(rowToPublicUser);
  if (envEmail) list.unshift(envAdminPublicUser(!!rows.find((r) => r.email === envNorm)?.totp_enabled_at));
  return list;
}

export async function getUser(email: string): Promise<PublicUser | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const row = await (await getDb()).queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
  if (isEnvAdmin(normalized)) return envAdminPublicUser(!!row?.totp_enabled_at);
  return row ? rowToPublicUser(row) : null;
}

export async function createUser(input: CreateUserInput): Promise<CreateUserResult> {
  const email = normalizeEmail(input.email);
  if (!email) throw new UserValidationError('Email is required');
  if (isEnvAdmin(email)) throw new UserExistsError('This email is reserved');
  if (input.role !== 'admin' && input.role !== 'user') throw new UserValidationError('Role must be "admin" or "user"');
  if (!Number.isInteger(input.permanentDeleteLimit) || input.permanentDeleteLimit < 0) throw new UserValidationError('permanentDeleteLimit must be an integer greater than or equal to 0');
  const hasPassword = typeof input.password === 'string' && input.password.length > 0;
  if (hasPassword && (input.password as string).length < PASSWORD_MIN_LENGTH) throw new UserValidationError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
  const passwordHash = hasPassword ? await bcrypt.hash(input.password as string, BCRYPT_ROUNDS) : '';
  const invite = !hasPassword || input.requireInviteVerification ? generateInviteToken() : null;
  const createdAt = new Date().toISOString();
  const status: UserStatus = invite ? 'invited' : 'active';
  await (await getDb()).transaction(async (tx) => {
    if (await tx.queryOne('SELECT email FROM users WHERE email = ?', [email])) throw new UserExistsError('A user with this email already exists');
    await tx.execute(
      'INSERT INTO users (email, password_hash, role, permanent_delete_limit, created_at, status, totp_secret, totp_enabled_at, last_totp_step, invite_token_hash, invite_expires_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)',
      [email, passwordHash, input.role, input.permanentDeleteLimit, createdAt, status, invite?.hash ?? null, invite?.expiresAt ?? null]
    );
  });
  return { user: { email, role: input.role, permanentDeleteLimit: input.permanentDeleteLimit, createdAt, status, totpEnabled: false, invitePending: status === 'invited' }, inviteToken: invite?.token ?? null };
}

export async function updateUser(email: string, patch: UpdateUserPatch): Promise<PublicUser> {
  const normalized = normalizeEmail(email);
  if (isEnvAdmin(normalized)) throw new ImmutableUserError('The environment administrator cannot be modified');
  if (patch.role !== undefined && patch.role !== 'admin' && patch.role !== 'user') throw new UserValidationError('Role must be "admin" or "user"');
  if (patch.permanentDeleteLimit !== undefined && (!Number.isInteger(patch.permanentDeleteLimit) || patch.permanentDeleteLimit < 0)) throw new UserValidationError('permanentDeleteLimit must be an integer greater than or equal to 0');
  let newHash: string | undefined;
  if (patch.password !== undefined) {
    if (typeof patch.password !== 'string' || patch.password.length < PASSWORD_MIN_LENGTH) throw new UserValidationError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    newHash = await bcrypt.hash(patch.password, BCRYPT_ROUNDS);
  }
  return (await getDb()).transaction(async (tx) => {
    const cur = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!cur) throw new UserNotFoundError('User not found');
    await tx.execute(
      'UPDATE users SET role = ?, permanent_delete_limit = ?, password_hash = ?, status = ?, invite_token_hash = ?, invite_expires_at = ? WHERE email = ?',
      [patch.role ?? (cur.role === 'admin' ? 'admin' : 'user'), patch.permanentDeleteLimit ?? Number(cur.permanent_delete_limit ?? 0), newHash ?? cur.password_hash, newHash ? 'active' : cur.status, newHash ? null : cur.invite_token_hash, newHash ? null : cur.invite_expires_at, normalized]
    );
    const updated = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!updated) throw new UserNotFoundError('User not found');
    return rowToPublicUser(updated);
  });
}

export async function deleteUser(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (isEnvAdmin(normalized)) throw new ImmutableUserError('The environment administrator cannot be deleted');
  if ((await (await getDb()).execute('DELETE FROM users WHERE email = ?', [normalized])).changes === 0) throw new UserNotFoundError('User not found');
}
