import { config as loadEnv } from 'dotenv';

loadEnv({ quiet: true });

export const JWT_SECRET = process.env.JWT_SECRET ?? 'local-dev-jwt-secret';

/** Access token expira em 1 hora. */
export const JWT_EXPIRES_IN_SECONDS = 60 * 60;

export const BCRYPT_SALT_ROUNDS = 10;

export const MIN_PASSWORD_LENGTH = 8;
