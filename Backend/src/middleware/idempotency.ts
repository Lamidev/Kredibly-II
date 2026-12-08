import crypto from "crypto";
import { Request, Response, NextFunction } from "express";

interface CachedIdempotencyEntry {
  status: "in_progress" | "completed";
  bodyHash: string;
  statusCode?: number;
  responseBody?: unknown;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ENTRIES = 5_000;

const store = new Map<string, CachedIdempotencyEntry>();

function pruneExpired(now: number) {
  if (store.size < 200) return;
  for (const [key, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(key);
    }
  }
  while (store.size > MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

function hashRequestBody(body: unknown): string {
  const serialized = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

/**
 * Optional Idempotency-Key middleware for mutating endpoints.
 * - If no `Idempotency-Key` header is sent, passes through normally (backward-compatible).
 * - If sent, prevents duplicate execution on double-taps or network retries and replays the
 *   original 2xx JSON response for the same key + request payload.
 */
export function idempotencyMiddleware(scope: string, ttlMs = DEFAULT_TTL_MS) {
  return (req: Request, res: Response, next: NextFunction) => {
    const rawKey = req.header("idempotency-key")?.trim();
    if (!rawKey) {
      return next();
    }

    if (rawKey.length < 8 || rawKey.length > 128 || !/^[\x21-\x7E]+$/.test(rawKey)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Idempotency-Key header.",
      });
    }

    const now = Date.now();
    pruneExpired(now);

    const actor = req.storeId || req.user?.id || req.ip || "anon";
    const cacheKey = `${scope}:${actor}:${rawKey}`;
    const bodyHash = hashRequestBody(req.body);

    const existing = store.get(cacheKey);
    if (existing && existing.expiresAt > now) {
      if (existing.bodyHash !== bodyHash) {
        return res.status(409).json({
          success: false,
          message: "Idempotency key was already used with a different request payload.",
        });
      }

      if (existing.status === "in_progress") {
        return res.status(409).json({
          success: false,
          message: "A matching request is already in progress. Please wait a moment.",
        });
      }

      res.setHeader("Idempotency-Replayed", "true");
      return res.status(existing.statusCode || 200).json(existing.responseBody);
    }

    store.set(cacheKey, {
      status: "in_progress",
      bodyHash,
      expiresAt: now + 2 * 60 * 1000, // 2-minute in-flight lock
    });

    const originalJson = res.json.bind(res);
    let settled = false;

    res.json = ((payload: unknown) => {
      if (!settled) {
        settled = true;
        if (res.statusCode >= 200 && res.statusCode < 300) {
          store.set(cacheKey, {
            status: "completed",
            bodyHash,
            statusCode: res.statusCode,
            responseBody: payload,
            expiresAt: Date.now() + ttlMs,
          });
        } else {
          // Do not cache failed responses so transient errors can be retried
          store.delete(cacheKey);
        }
      }
      return originalJson(payload);
    }) as Response["json"];

    res.on("close", () => {
      if (!settled) {
        const cur = store.get(cacheKey);
        if (cur?.status === "in_progress") {
          store.delete(cacheKey);
        }
      }
    });

    return next();
  };
}
