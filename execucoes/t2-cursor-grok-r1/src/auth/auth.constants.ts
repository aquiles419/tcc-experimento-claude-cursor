export const JWT_EXPIRES_IN_SECONDS = 60 * 60;

const FALLBACK_JWT_SECRET = 'dev-only-jwt-secret-change-me';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (typeof secret === 'string' && secret.length > 0) {
    return secret;
  }
  return FALLBACK_JWT_SECRET;
}
