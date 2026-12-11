import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT_KEY_LENGTH = 32;

export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_TOO_SHORT_MESSAGE =
  'A senha deve ter no mínimo 8 caracteres.';

export function isValidPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= MIN_PASSWORD_LENGTH;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const separator = stored.indexOf(':');
  if (separator <= 0) {
    return false;
  }

  const salt = stored.slice(0, separator);
  const derived = stored.slice(separator + 1);
  const expected = Buffer.from(derived, 'hex');
  const actual = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  if (expected.length !== actual.length) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}
