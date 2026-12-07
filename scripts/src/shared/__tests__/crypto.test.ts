import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret, maskSecret } from '../crypto';

describe('crypto', () => {
  const key = randomBytes(32).toString('base64');
  it('round-trips and uses a fresh IV', () => {
    const a = encryptSecret('app-password', key);
    expect(a).not.toBe(encryptSecret('app-password', key));
    expect(decryptSecret(a, key)).toBe('app-password');
  });
  it('rejects a wrong key', () => {
    expect(() => decryptSecret(encryptSecret('x', key), randomBytes(32).toString('base64'))).toThrow();
  });
  it('masks', () => expect(maskSecret('sk-1234567890abcd')).toBe('sk-••••abcd'));
});
