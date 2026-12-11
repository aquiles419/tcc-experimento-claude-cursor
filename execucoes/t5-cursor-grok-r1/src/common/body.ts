function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readBody(body: unknown): Record<string, unknown> {
  if (isRecord(body)) {
    return body;
  }
  return {};
}
