import type { ApiTokenInfo, PasteVisibility, RegistrationMode, StorageStats } from '../../shared/types';

export interface DemoPaste {
  id: string;
  name: string;
  content: string;
  permanent: boolean;
  visibility?: PasteVisibility;
  tags?: string[];
  burnAfterRead?: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  owner: string | null;
  sharedWith: string[];
  version: number;
}

export interface DemoUser {
  email: string;
  role: 'admin' | 'user';
  status: 'active' | 'invited';
  permanentDeleteLimit: number;
  totpEnabled: boolean;
  invitePending: boolean;
  hasPasskey: boolean;
  immutable: boolean;
  createdAt: string;
}

export interface DemoSession {
  id: string;
  email: string;
  role: 'admin' | 'user';
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface DemoState {
  pastes: Map<string, DemoPaste>;
  users: Map<string, DemoUser>;
  sessions: DemoSession[];
  tokens: ApiTokenInfo[];
  currentUser: { email: string; role: 'admin' | 'user'; permanentDeleteLimit: number | null } | null;
  registrationMode: RegistrationMode;
  requireEmailVerification: boolean;
  defaultDeleteLimit: number;
  maxPastesPerUser: number;
  maxPublicPastesPerUser: number;
  maxPrivatePastesPerUser: number;
  maxStorageMbPerUser: number;
}

export const demoState: DemoState = {
  pastes: new Map(), users: new Map(), sessions: [], tokens: [], currentUser: null,
  registrationMode: 'invite', requireEmailVerification: false, defaultDeleteLimit: 2,
  maxPastesPerUser: 100, maxPublicPastesPerUser: 0, maxPrivatePastesPerUser: 25, maxStorageMbPerUser: 10,
};

export function estimateCompressedBytes(text: string): number {
  const raw = new TextEncoder().encode(text).byteLength;
  return raw <= 12 ? raw + 1 : Math.max(14, Math.round(raw * 0.22));
}

export function computeDemoStorageStats(): StorageStats {
  let rawBytes = 0;
  let storedBytes = 0;
  for (const p of demoState.pastes.values()) {
    rawBytes += new TextEncoder().encode(p.content).byteLength;
    storedBytes += estimateCompressedBytes(p.content);
  }
  return {
    pasteCount: demoState.pastes.size,
    rawBytes,
    storedBytes,
    dbFileBytes: storedBytes + 16_384,
    savingsPercent: rawBytes > 0 ? Math.max(0, Math.round((1 - storedBytes / rawBytes) * 1000) / 10) : 0,
  };
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function randomShortId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function parseJson(init?: RequestInit): Promise<Record<string, unknown>> {
  try { return typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}; } catch { return {}; }
}
