import { BadRequestException } from '@nestjs/common';

const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
export const MIN_PASSWORD_LENGTH = 8;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_REGEX.test(email)) return null;
  return email;
}

export function requireEmail(value: unknown): string {
  const email = normalizeEmail(value);
  if (!email) throw new BadRequestException('E-mail inválido');
  return email;
}

export function requirePassword(value: unknown, field = 'Senha'): string {
  if (typeof value !== 'string' || value.length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestException(
      `${field} deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
    );
  }
  return value;
}

export function bodyOf(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}
