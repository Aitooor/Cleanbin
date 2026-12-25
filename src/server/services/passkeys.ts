import { normalizeEmail } from '../../shared/validation.js';
import { getDb } from '../db/index.js';
import { consumeChallenge, fromBase64Url, getUserID, saveChallenge, toBase64Url } from './passkeyChallenges.js';

export { consumeChallenge, fromBase64Url, getUserID, saveChallenge, toBase64Url };

interface PasskeyRow {
  email: string;
  rp_id: string;
  credential_id: string;
  credential_public_key: string;
  counter: number | string;
  transports: string;
  user_id: string;
  created_at: string;
}

export interface PasskeyRecord { credentialID: string; credentialPublicKey: string; counter: number; transports: string[]; userID: string; email: string; rpID: string; createdAt: string; }

const normalizeRpId = (rpId?: string) => (rpId ?? '').trim().toLowerCase();

function rowToRecord(row: PasskeyRow): PasskeyRecord {
  let transports: string[] = [];
  try {
    const parsed = JSON.parse(row.transports);
    if (Array.isArray(parsed)) transports = parsed.map(String);
  } catch { transports = []; }
  return {
    credentialID: row.credential_id,
    credentialPublicKey: row.credential_public_key,
    counter: Number(row.counter ?? 0),
    transports,
    userID: row.user_id,
    email: row.email,
    rpID: row.rp_id || '',
    createdAt: row.created_at,
  };
}

export async function getPasskey(email: string, rpId?: string): Promise<PasskeyRecord | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const db = await getDb();
  const row = rpId !== undefined
    ? await db.queryOne<PasskeyRow>('SELECT * FROM passkeys WHERE email = ? AND rp_id = ?', [normalized, normalizeRpId(rpId)])
    : await db.queryOne<PasskeyRow>('SELECT * FROM passkeys WHERE email = ? LIMIT 1', [normalized]);
  return row ? rowToRecord(row) : null;
}

export const hasPasskey = async (email: string, rpId?: string) => (await getPasskey(email, rpId)) !== null;

export async function hasAnyPasskey(rpId?: string): Promise<boolean> {
  const db = await getDb();
  const row = rpId !== undefined
    ? await db.queryOne<{ email: string }>('SELECT email FROM passkeys WHERE rp_id = ? LIMIT 1', [normalizeRpId(rpId)])
    : await db.queryOne<{ email: string }>('SELECT email FROM passkeys LIMIT 1');
  return !!row;
}

export async function listCredentialIds(rpId?: string): Promise<{ id: string; transports: string[] }[]> {
  const db = await getDb();
  const rows = rpId !== undefined
    ? await db.query<PasskeyRow>('SELECT * FROM passkeys WHERE rp_id = ?', [normalizeRpId(rpId)])
    : await db.query<PasskeyRow>('SELECT * FROM passkeys');
  return rows.map((row) => ({ id: row.credential_id, transports: rowToRecord(row).transports }));
}

export async function findPasskeyByCredentialId(credentialID: string): Promise<PasskeyRecord | null> {
  if (!credentialID) return null;
  const row = await (await getDb()).queryOne<PasskeyRow>('SELECT * FROM passkeys WHERE credential_id = ?', [credentialID]);
  return row ? rowToRecord(row) : null;
}

export async function savePasskey(record: PasskeyRecord): Promise<void> {
  const normalized = normalizeEmail(record.email);
  const rpId = normalizeRpId(record.rpID);
  const transportsJson = JSON.stringify(record.transports ?? []);
  await (await getDb()).transaction(async (tx) => {
    const existing = await tx.queryOne('SELECT email FROM passkeys WHERE email = ? AND rp_id = ?', [normalized, rpId]);
    if (existing) {
      await tx.execute('UPDATE passkeys SET credential_id = ?, credential_public_key = ?, counter = ?, transports = ?, user_id = ?, created_at = ? WHERE email = ? AND rp_id = ?', [record.credentialID, record.credentialPublicKey, record.counter, transportsJson, record.userID, record.createdAt, normalized, rpId]);
    } else {
      await tx.execute('INSERT INTO passkeys (email, rp_id, credential_id, credential_public_key, counter, transports, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [normalized, rpId, record.credentialID, record.credentialPublicKey, record.counter, transportsJson, record.userID, record.createdAt]);
    }
  });
}

export async function deletePasskey(email: string, rpId?: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  const db = await getDb();
  if (rpId !== undefined) await db.execute('DELETE FROM passkeys WHERE email = ? AND rp_id = ?', [normalized, normalizeRpId(rpId)]);
  else await db.execute('DELETE FROM passkeys WHERE email = ?', [normalized]);
}
