import type { UserRole } from '../../shared/types.js';

export interface SessionRow {
  id: string;
  email: string;
  role: string;
  user_agent: string;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

export interface SessionRecord {
  id: string;
  email: string;
  role: UserRole;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export function toSessionRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'user',
    userAgent: row.user_agent,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at ?? null,
  };
}
