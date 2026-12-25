import type { RegistrationMode } from './auth.js';

export interface UserQuotaUsage {
  pasteCount: number;
  publicCount: number;
  privateCount: number;
  rawBytes: number;
  storedBytes: number;
  maxPastesPerUser: number;
  maxPublicPastesPerUser: number | null;
  maxPrivatePastesPerUser: number | null;
  maxStorageMbPerUser: number;
}

export interface StorageStats {
  pasteCount: number;
  rawBytes: number;
  storedBytes: number;
  dbFileBytes: number | null;
  savingsPercent: number;
}

export interface AppSettings {
  registrationMode: RegistrationMode;
  requireEmailVerification?: boolean;
  defaultUserDeleteLimit?: number;
  maxPastesPerUser?: number;
  maxPublicPastesPerUser?: number | null;
  maxPrivatePastesPerUser?: number | null;
  maxStorageMbPerUser?: number;
  mailerConfigured?: boolean;
  storage?: StorageStats;
}
