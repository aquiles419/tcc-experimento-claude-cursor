import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function unquote(value: string): string {
  const quotedWithDouble = value.startsWith('"') && value.endsWith('"');
  const quotedWithSingle = value.startsWith("'") && value.endsWith("'");
  if (quotedWithDouble || quotedWithSingle) {
    return value.slice(1, -1);
  }
  return value;
}

export function loadEnvFile(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separator = trimmed.indexOf('=');
    if (separator <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();
    if (process.env[key] !== undefined) {
      continue;
    }

    process.env[key] = unquote(trimmed.slice(separator + 1).trim());
  }
}
