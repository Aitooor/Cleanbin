import type { UserRole } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import { getDb } from '../../db/index.js';
import { generateInviteToken, hashInviteToken } from '../invites.js';
import { generateTotpSecret, verifyTotpStep } from '../totp.js';
import { type AccountAuthState, ensureEnvAdminRecord, ImmutableUserError, isEnvAdmin, safeEqualStrings, UserNotFoundError, type UserRow, UserValidationError } from './model.js';

export async function resolveInviteEmail(token: string): Promise<string | null> {
  if (!token) return null;
  const hash = hashInviteToken(token);
  const rows = await (await getDb()).query<UserRow>('SELECT * FROM users WHERE invite_token_hash IS NOT NULL');
  const matched = rows.find((r) => r.invite_token_hash && safeEqualStrings(r.invite_token_hash, hash));
  if (!matched?.invite_expires_at || new Date(matched.invite_expires_at).getTime() < Date.now()) return null;
  return matched.email;
}

export async function issueInviteToken(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  if (isEnvAdmin(normalized)) throw new ImmutableUserError('The environment administrator cannot be invited');
  return (await getDb()).transaction(async (tx) => {
    const row = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!row) throw new UserNotFoundError('User not found');
    if (row.status !== 'invited') throw new UserValidationError('Only pending invitations can be resent');
    const invite = generateInviteToken();
    await tx.execute('UPDATE users SET invite_token_hash = ?, invite_expires_at = ? WHERE email = ?', [invite.hash, invite.expiresAt, normalized]);
    return invite.token;
  });
}

export async function issuePasswordResetToken(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  return (await getDb()).transaction(async (tx) => {
    if (!(await ensureEnvAdminRecord(tx, normalized))) throw new UserNotFoundError('User not found');
    const invite = generateInviteToken();
    await tx.execute('UPDATE users SET invite_token_hash = ?, invite_expires_at = ? WHERE email = ?', [invite.hash, invite.expiresAt, normalized]);
    return invite.token;
  });
}

export async function startTotpSetup(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  return (await getDb()).transaction(async (tx) => {
    if (!(await ensureEnvAdminRecord(tx, normalized))) throw new UserNotFoundError('User not found');
    const secret = generateTotpSecret();
    await tx.execute('UPDATE users SET totp_secret = ?, totp_enabled_at = NULL, last_totp_step = NULL WHERE email = ?', [secret, normalized]);
    return secret;
  });
}

export async function activateUserWithoutTotp(email: string): Promise<AccountAuthState | null> {
  const normalized = normalizeEmail(email);
  return (await getDb()).transaction(async (tx) => {
    const row = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!row) return null;
    if (isEnvAdmin(normalized) || row.role === 'admin') throw new UserValidationError('Two-factor authentication is mandatory for administrator accounts');
    if (!row.password_hash) throw new UserValidationError('A password is required before activating this account');
    await tx.execute("UPDATE users SET status = 'active', invite_token_hash = NULL, invite_expires_at = NULL WHERE email = ?", [normalized]);
    return { email: normalized, role: 'user', status: 'active', totpEnabled: Boolean(row.totp_enabled_at), invitePending: false };
  });
}

export async function enableTotp(email: string, code: string): Promise<AccountAuthState | null> {
  const normalized = normalizeEmail(email);
  return (await getDb()).transaction(async (tx) => {
    const row = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!row?.totp_secret) return null;
    const matchedStep = verifyTotpStep(row.totp_secret, code);
    if (matchedStep === null) return null;
    await tx.execute("UPDATE users SET totp_enabled_at = ?, last_totp_step = ?, status = 'active', invite_token_hash = NULL, invite_expires_at = NULL WHERE email = ?", [new Date().toISOString(), matchedStep, normalized]);
    const role: UserRole = isEnvAdmin(normalized) || row.role === 'admin' ? 'admin' : 'user';
    return { email: normalized, role, status: 'active', totpEnabled: true, invitePending: false };
  });
}

export async function disableTotp(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  const db = await getDb();
  const row = await db.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
  if (!row) { if (isEnvAdmin(normalized)) return; throw new UserNotFoundError('User not found'); }
  await db.execute('UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, last_totp_step = NULL WHERE email = ?', [normalized]);
}

export async function verifyAndConsumeTotp(email: string, code: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  return (await getDb()).transaction(async (tx) => {
    const row = await tx.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [normalized]);
    if (!row?.totp_enabled_at || !row.totp_secret) return false;
    const matchedStep = verifyTotpStep(row.totp_secret, code);
    const lastStep = row.last_totp_step !== null ? Number(row.last_totp_step) : null;
    if (matchedStep === null || (lastStep !== null && Number.isFinite(lastStep) && matchedStep <= lastStep)) return false;
    await tx.execute('UPDATE users SET last_totp_step = ? WHERE email = ?', [matchedStep, normalized]);
    return true;
  });
}
