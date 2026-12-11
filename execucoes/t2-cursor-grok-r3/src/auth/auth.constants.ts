import '../load-env';

const DEFAULT_JWT_SECRET = 'dev-jwt-secret-change-me';

export const JWT_EXPIRES_IN_SECONDS = 60 * 60;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (typeof secret === 'string' && secret.length > 0) {
    return secret;
  }

  return DEFAULT_JWT_SECRET;
}
