export const JWT_EXPIRES_IN = "1h";

export function getJwtSecret(): string {
  return process.env.JWT_SECRET ?? "dev-only-insecure-secret-change-me";
}
