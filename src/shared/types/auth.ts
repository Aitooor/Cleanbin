export type SessionRole = 'admin' | 'user';
export type UserRole = SessionRole;
export type UserStatus = 'invited' | 'active';
export type RegistrationMode = 'invite' | 'open';

export interface DashboardSession {
  sessionEmail: string;
  sessionRole: SessionRole;
  permanentDeleteLimit: number | null;
}

export interface DashboardUser {
  email: string;
  role: SessionRole;
  permanentDeleteLimit: number;
  createdAt: string;
  status: UserStatus;
  totpEnabled: boolean;
  invitePending: boolean;
  hasPasskey: boolean;
  immutable?: boolean;
  pasteCount?: number;
  storedBytes?: number;
}

export interface DashboardSessionInfo {
  id: string;
  email: string;
  role: SessionRole;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}
