import net from "net";
import { AppError } from "../middleware/errorHandler";

/**
 * Official browser Web Push service hostnames/suffixes.
 * Restricting push subscription endpoints to this allowlist prevents SSRF
 * against localhost, private cloud metadata IPs, or arbitrary third-party hosts.
 */
const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.api.opera.com",
]);

const ALLOWED_PUSH_HOST_SUFFIXES = [
  ".push.services.mozilla.com",
  ".notify.windows.com",
  ".push.apple.com",
  ".push.samsungosp.com",
  ".push.services.mozilla.org",
];

export function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);

    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;

    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || net.isIP(host) !== 0) return false;

    if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;

    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) && host.length > suffix.length
    );
  } catch {
    return false;
  }
}

export function assertValidPushEndpoint(endpoint: string): void {
  if (!isValidPushEndpoint(endpoint)) {
    throw new AppError(
      "Unsupported push notification endpoint. Please enable notifications from a standard browser.",
      400
    );
  }
}
