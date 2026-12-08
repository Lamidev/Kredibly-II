import { AppError } from "../middleware/errorHandler";

interface LoginThrottleEntry {
  failures: number;
  lockedUntil: number;
  lastFailureAt: number;
}

interface OtpAttemptEntry {
  failures: number;
  updatedAt: number;
}

const MAX_ENTRIES = 10_000;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // Reset failure streak after 15 min quiet period
const OTP_WINDOW_MS = 20 * 60 * 1000;

const loginFailures = new Map<string, LoginThrottleEntry>();
const otpFailures = new Map<string, OtpAttemptEntry>();

function pruneMap<T>(map: Map<string, T>, isExpired: (v: T) => boolean) {
  if (map.size < 250) return;
  for (const [k, v] of map.entries()) {
    if (isExpired(v)) map.delete(k);
  }
  while (map.size > MAX_ENTRIES) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
}

function normalizeKey(scope: string, identifier: string): string {
  return `${scope}:${identifier.trim().toLowerCase()}`;
}

/**
 * Per-account pre-bcrypt backoff guard.
 * Call BEFORE running bcrypt.compare() so distributed botnets targeting one email
 * cannot exhaust server CPU.
 */
export function assertLoginNotThrottled(scope: string, identifier: string): void {
  const key = normalizeKey(scope, identifier);
  const entry = loginFailures.get(key);
  if (!entry) return;

  const now = Date.now();
  if (entry.lockedUntil > now) {
    const waitSec = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    const waitLabel =
      waitSec >= 60
        ? `${Math.ceil(waitSec / 60)} minute${Math.ceil(waitSec / 60) === 1 ? "" : "s"}`
        : `${waitSec} second${waitSec === 1 ? "" : "s"}`;
    throw new AppError(
      `Too many failed login attempts for this account. Please wait ${waitLabel} and try again.`,
      429
    );
  }
}

export function recordLoginFailure(scope: string, identifier: string): void {
  const now = Date.now();
  pruneMap(loginFailures, (v) => now - v.lastFailureAt > FAILURE_WINDOW_MS && v.lockedUntil <= now);

  const key = normalizeKey(scope, identifier);
  const existing = loginFailures.get(key);
  const failures =
    existing && now - existing.lastFailureAt <= FAILURE_WINDOW_MS
      ? existing.failures + 1
      : 1;

  // Exponential backoff starting at the 5th consecutive failure
  let lockMs = 0;
  if (failures === 5) lockMs = 30 * 1000;
  else if (failures === 6) lockMs = 60 * 1000;
  else if (failures === 7) lockMs = 2 * 60 * 1000;
  else if (failures === 8) lockMs = 5 * 60 * 1000;
  else if (failures >= 9) lockMs = 15 * 60 * 1000;

  loginFailures.set(key, {
    failures,
    lockedUntil: lockMs > 0 ? now + lockMs : 0,
    lastFailureAt: now,
  });
}

export function clearLoginFailures(scope: string, identifier: string): void {
  loginFailures.delete(normalizeKey(scope, identifier));
}

/**
 * Tracks wrong 6-digit OTP guesses per account.
 * Returns `true` when `maxAttempts` is reached so the caller can immediately
 * invalidate the active code in the database and force a fresh code request.
 */
export function recordOtpFailure(
  scope: string,
  identifier: string,
  maxAttempts = 5
): boolean {
  const now = Date.now();
  pruneMap(otpFailures, (v) => now - v.updatedAt > OTP_WINDOW_MS);

  const key = normalizeKey(scope, identifier);
  const existing = otpFailures.get(key);
  const failures =
    existing && now - existing.updatedAt <= OTP_WINDOW_MS
      ? existing.failures + 1
      : 1;

  if (failures >= maxAttempts) {
    otpFailures.delete(key);
    return true;
  }

  otpFailures.set(key, { failures, updatedAt: now });
  return false;
}

export function clearOtpFailures(scope: string, identifier: string): void {
  otpFailures.delete(normalizeKey(scope, identifier));
}
