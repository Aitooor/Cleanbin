import { base64UrlToBytes, bytesToBase64Url } from './e2ee';

const E2EE_PASSWORD_PREFIX = 'cb-e2ee:v2p:';
const PBKDF2_ITERATIONS = 250_000;

interface PasswordEnvelope {
  v: 2;
  name: string;
  content: string;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function deriveAesKey(password: string, salt: Uint8Array, usage: KeyUsage): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export function isPasswordEncryptedContent(content: string): boolean {
  return typeof content === 'string' && content.startsWith(E2EE_PASSWORD_PREFIX);
}

export async function encryptPasteWithPassword(
  plain: { name: string; content: string },
  password: string
): Promise<string> {
  if (!password) throw new Error('Password is required');
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, 'encrypt');
  const encoded = new TextEncoder().encode(
    JSON.stringify({ v: 2, name: plain.name, content: plain.content } satisfies PasswordEnvelope)
  );
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return `${E2EE_PASSWORD_PREFIX}${bytesToBase64Url(salt)}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`;
}

export async function decryptPasteWithPassword(
  payload: string,
  password: string
): Promise<{ name: string; content: string }> {
  if (!isPasswordEncryptedContent(payload)) {
    throw new Error('Payload is not password-encrypted');
  }
  const parts = payload.slice(E2EE_PASSWORD_PREFIX.length).split('.');
  if (parts.length !== 3) throw new Error('Malformed password-encrypted payload');

  const salt = base64UrlToBytes(parts[0]);
  const iv = base64UrlToBytes(parts[1]);
  const ciphertext = base64UrlToBytes(parts[2]);
  if (salt.byteLength !== 16 || iv.byteLength !== 12) {
    throw new Error('Invalid password-encrypted envelope');
  }

  const key = await deriveAesKey(password, salt, 'decrypt');
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext)
  );
  const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as Partial<PasswordEnvelope>;
  return {
    name: typeof parsed.name === 'string' ? parsed.name : '',
    content: typeof parsed.content === 'string' ? parsed.content : '',
  };
}
