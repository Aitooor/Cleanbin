import crypto from 'node:crypto';
import type { UserRole } from '../../shared/types.js';
import { normalizeEmail } from '../../shared/validation.js';
import { getDb } from '../db/index.js';
import { type SessionRecord, type SessionRow, toSessionRecord } from './sessionTypes.js';

export type { SessionRecord };
export const MAX_SESSIONS_PER_USER = 20;
const REVOKED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export async function createUserSession(email: string, role: UserRole, userAgent: string): Promise<SessionRecord> {
  const normalized = normalizeEmail(email);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const cutoffIso = new Date(now - REVOKED_RETENTION_MS).toISOString();
  const id = crypto.randomUUID();
  const trimmedAgent = userAgent.slice(0, 400);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM sessions WHERE revoked_at IS NOT NULL AND revoked_at < ?', [cutoffIso]);
    const active = await tx.query<SessionRow>('SELECT * FROM sessions WHERE email = ? AND revoked_at IS NULL ORDER BY last_seen_at ASC', [normalized]);
    if (active.length >= MAX_SESSIONS_PER_USER) {
      for (const item of active.slice(0, active.length - MAX_SESSIONS_PER_USER + 1)) {
        await tx.execute('UPDATE sessions SET revoked_at = ? WHERE id = ?', [nowIso, item.id]);
      }
    }
    await tx.execute('INSERT INTO sessions (id, email, role, user_agent, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)', [id, normalized, role, trimmedAgent, nowIso, nowIso]);
  });
  return { id, email: normalized, role, userAgent: trimmedAgent, createdAt: nowIso, lastSeenAt: nowIso, revokedAt: null };
}

export async function getSession(id: string): Promise<SessionRecord | null> {
  if (!id) return null;
  const row = await (await getDb()).queryOne<SessionRow>('SELECT * FROM sessions WHERE id = ?', [id]);
  return row ? toSessionRecord(row) : null;
}

export const isSessionActive = async (id: string): Promise<boolean> => {
  const record = id ? await getSession(id) : null;
  return !!record && !record.revokedAt;
};

export async function touchSession(id: string): Promise<void> {
  if (!id) return;
  const db = await getDb();
  const row = await db.queryOne<SessionRow>('SELECT * FROM sessions WHERE id = ?', [id]);
  if (!row || row.revoked_at || Date.now() - new Date(row.last_seen_at).getTime() < TOUCH_INTERVAL_MS) return;
  await db.execute('UPDATE sessions SET last_seen_at = ? WHERE id = ?', [new Date().toISOString(), id]);
}

export async function listUserSessions(email: string): Promise<SessionRecord[]> {
  const rows = await (await getDb()).query<SessionRow>('SELECT * FROM sessions WHERE email = ? AND revoked_at IS NULL ORDER BY last_seen_at DESC', [normalizeEmail(email)]);
  return rows.map(toSessionRecord);
}

export async function revokeSession(id: string): Promise<boolean> {
  if (!id) return false;
  return (await (await getDb()).execute('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', [new Date().toISOString(), id])).changes > 0;
}

export async function revokeUserSessions(email: string): Promise<number> {
  return (await (await getDb()).execute('UPDATE sessions SET revoked_at = ? WHERE email = ? AND revoked_at IS NULL', [new Date().toISOString(), normalizeEmail(email)])).changes;
}
