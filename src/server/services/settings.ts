import type { RegistrationMode } from '../../shared/types.js';
import { getMetaValue, setMetaValue } from './metaStore.js';

const KEYS = {
  regMode: 'registration_mode',
  verifyEmail: 'require_email_verification',
  deleteLimit: 'default_user_delete_limit',
  maxPastes: 'max_pastes_per_user',
  maxPublic: 'max_public_pastes_per_user',
  maxPrivate: 'max_private_pastes_per_user',
  maxStorageMb: 'max_storage_mb_per_user',
} as const;

export interface ServerSettings {
  registrationMode: RegistrationMode;
  requireEmailVerification: boolean;
  defaultUserDeleteLimit: number;
  maxPastesPerUser: number;
  maxPublicPastesPerUser: number;
  maxPrivatePastesPerUser: number;
  maxStorageMbPerUser: number;
}

const readCount = (raw: string | null, fallback: number): number => {
  const parsed = raw !== null ? Number.parseInt(raw, 10) : fallback;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
};

export async function getServerSettings(): Promise<ServerSettings> {
  const [rawMode, rawVerify, rawLimit, rawMaxPastes, rawMaxPublic, rawMaxPrivate, rawMaxMb] =
    await Promise.all(Object.values(KEYS).map((key) => getMetaValue(key)));
  const envMode = process.env.REGISTRATION_MODE?.trim().toLowerCase() === 'open' ? 'open' : 'invite';
  const parsedMb = rawMaxMb !== null ? Number.parseFloat(rawMaxMb) : 10;

  return {
    registrationMode: rawMode === 'open' || rawMode === 'invite' ? rawMode : envMode,
    requireEmailVerification: rawVerify === '1' || rawVerify === 'true',
    defaultUserDeleteLimit: readCount(rawLimit, 2),
    maxPastesPerUser: readCount(rawMaxPastes, 100),
    maxPublicPastesPerUser: readCount(rawMaxPublic, 0),
    maxPrivatePastesPerUser: readCount(rawMaxPrivate, 25),
    maxStorageMbPerUser: Number.isFinite(parsedMb) && parsedMb >= 0 ? Math.round(parsedMb * 100) / 100 : 10,
  };
}

export async function updateServerSettings(patch: Partial<ServerSettings>): Promise<ServerSettings> {
  if (patch.registrationMode === 'invite' || patch.registrationMode === 'open') {
    await setMetaValue(KEYS.regMode, patch.registrationMode);
  }
  if (typeof patch.requireEmailVerification === 'boolean') {
    await setMetaValue(KEYS.verifyEmail, patch.requireEmailVerification ? '1' : '0');
  }
  const intUpdates: Array<[number | undefined, string]> = [
    [patch.defaultUserDeleteLimit, KEYS.deleteLimit],
    [patch.maxPastesPerUser, KEYS.maxPastes],
    [patch.maxPublicPastesPerUser, KEYS.maxPublic],
    [patch.maxPrivatePastesPerUser, KEYS.maxPrivate],
  ];
  for (const [val, key] of intUpdates) {
    if (val !== undefined && Number.isInteger(val) && val >= 0) await setMetaValue(key, String(val));
  }
  if (patch.maxStorageMbPerUser !== undefined && Number.isFinite(patch.maxStorageMbPerUser) && patch.maxStorageMbPerUser >= 0) {
    await setMetaValue(KEYS.maxStorageMb, String(Math.round(patch.maxStorageMbPerUser * 100) / 100));
  }
  return getServerSettings();
}
