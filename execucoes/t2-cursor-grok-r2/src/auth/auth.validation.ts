export function normalizeEmail(email: string): string {
  return email.trim();
}

export function isValidEmail(email: string): boolean {
  if (email.length === 0 || email.length > 254) {
    return false;
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) {
    return false;
  }

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  return isAtom(local) && isDomain(domain);
}

function isAtom(value: string): boolean {
  return value.length > 0 && !hasWhitespace(value);
}

function isDomain(domain: string): boolean {
  if (domain.length < 3 || !domain.includes('.')) {
    return false;
  }

  if (
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..') ||
    hasWhitespace(domain)
  ) {
    return false;
  }

  return true;
}

function hasWhitespace(value: string): boolean {
  return (
    value.includes(' ') ||
    value.includes('\t') ||
    value.includes('\n') ||
    value.includes('\r')
  );
}
