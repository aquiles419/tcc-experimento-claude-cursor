import { BadRequestException } from '@nestjs/common';

export const MIN_PASSWORD_LENGTH = 8;

export const SHORT_PASSWORD_MESSAGE =
  'A senha deve ter pelo menos 8 caracteres.';

export function assertValidEmail(email: unknown): asserts email is string {
  if (typeof email !== 'string' || !isValidEmail(email)) {
    throw new BadRequestException('E-mail inválido.');
  }
}

function isValidEmail(email: string): boolean {
  if (email.length === 0 || email.length > 254 || hasWhitespace(email)) {
    return false;
  }

  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) {
    return false;
  }

  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  return dot > 0 && dot < domain.length - 1;
}

function hasWhitespace(value: string): boolean {
  for (const character of value) {
    if (
      character === ' ' ||
      character === '\n' ||
      character === '\r' ||
      character === '\t' ||
      character === '\f' ||
      character === '\v'
    ) {
      return true;
    }
  }
  return false;
}

export function assertMinPassword(
  password: unknown,
): asserts password is string {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestException(SHORT_PASSWORD_MESSAGE);
  }
}
