import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const SCRYPT_PREFIX = 'scrypt';

export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_TOO_SHORT_MESSAGE =
  'A senha deve ter no mínimo 8 caracteres';

export function isPasswordLongEnough(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = await deriveKey(password, salt);
  return `${SCRYPT_PREFIX}$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false;
  }

  const salt = parts[1];
  const hash = parts[2];
  if (!salt || !hash) {
    return false;
  }

  const derived = await deriveKey(password, salt);
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== derived.length) {
    return false;
  }

  return timingSafeEqual(expected, derived);
}

async function deriveKey(password: string, salt: string): Promise<Buffer> {
  const derived = await scrypt(password, salt, KEY_LENGTH);
  if (!Buffer.isBuffer(derived)) {
    throw new Error('Falha ao derivar a senha');
  }
  return derived;
}
