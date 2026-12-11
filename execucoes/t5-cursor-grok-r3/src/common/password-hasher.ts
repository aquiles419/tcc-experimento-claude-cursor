import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SALT_BYTES = 16;
const HASH_BYTES = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_BYTES);
  const hash = scryptSync(password, salt, HASH_BYTES);
  return `${salt.toString('hex')}.${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const separator = stored.indexOf('.');
  if (separator <= 0) {
    return false;
  }

  const saltHex = stored.slice(0, separator);
  const hashHex = stored.slice(separator + 1);
  if (
    saltHex.length !== SALT_BYTES * 2 ||
    hashHex.length !== HASH_BYTES * 2
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length !== SALT_BYTES || expected.length !== HASH_BYTES) {
    return false;
  }

  const actual = scryptSync(password, salt, HASH_BYTES);
  return timingSafeEqual(actual, expected);
}
