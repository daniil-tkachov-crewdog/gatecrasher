// AES-256-GCM encryption for user secrets (AI key, email password, website account password). Server only.
// Replaces Electron safeStorage. Key: ENCRYPTION_KEY, 32 bytes as base64. Output: base64(iv | tag | data).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function key(keyB64: string): Buffer {
  const k = Buffer.from(keyB64, 'base64');
  if (k.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes, base64-encoded');
  return k;
}

export function encryptSecret(plain: string, keyB64: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(keyB64), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

export function decryptSecret(cipherB64: string, keyB64: string): string {
  const buf = Buffer.from(cipherB64, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(keyB64), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

/** Shows only the start and end of a secret, e.g. "sk-••••abcd". */
export function maskSecret(secret: string): string {
  return secret.length <= 8 ? '••••' : `${secret.slice(0, 3)}••••${secret.slice(-4)}`;
}
