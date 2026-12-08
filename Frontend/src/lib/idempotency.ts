const inflightKeys = new Map<string, { fingerprint: string; key: string }>();

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Returns a stable Idempotency-Key for a given scope + payload fingerprint.
 * Reuses the same key across retries of an identical payload, and rotates
 * automatically if the payload changes or after `clearIdempotencyKey(scope)`.
 */
export function getIdempotencyKey(scope: string, payload: unknown): string {
  const fingerprint = JSON.stringify(payload ?? {});
  const existing = inflightKeys.get(scope);
  if (existing && existing.fingerprint === fingerprint) {
    return existing.key;
  }
  const key = generateUuid();
  inflightKeys.set(scope, { fingerprint, key });
  return key;
}

export function clearIdempotencyKey(scope: string): void {
  inflightKeys.delete(scope);
}
