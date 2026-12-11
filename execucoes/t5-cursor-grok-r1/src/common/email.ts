const MAX_EMAIL_LENGTH = 254;

export function parseEmail(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const email = value.trim();
  if (
    email.length === 0 ||
    email.length > MAX_EMAIL_LENGTH ||
    hasWhitespace(email)
  ) {
    return null;
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) {
    return null;
  }

  const domain = email.slice(atIndex + 1);
  const dotIndex = domain.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === domain.length - 1) {
    return null;
  }

  return email;
}

function hasWhitespace(value: string): boolean {
  return Array.from(value).some((character) => character.trim().length === 0);
}
