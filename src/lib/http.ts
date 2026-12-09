import { NextResponse } from "next/server";
import { clientKey, rateLimit } from "./rateLimit";
import { AiError } from "./ai";

export interface ApiErrorBody {
  error: string;
  code?: string;
  retryAfter?: number;
  details?: unknown;
}

export function jsonError(status: number, message: string, extra: Omit<ApiErrorBody, "error"> = {}) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (extra.retryAfter) headers["Retry-After"] = String(extra.retryAfter);
  return NextResponse.json({ error: message, ...extra } satisfies ApiErrorBody, { status, headers });
}

/**
 * Enforces a per-session/IP rate limit. Every API route calls this first.
 * Returns a ready-to-return 429 response, or null when the request may proceed.
 */
export function enforceRateLimit(
  req: Request,
  sessionId: string,
  name: string,
  limit: number,
  windowMs: number,
): NextResponse | null {
  const result = rateLimit(clientKey(req, sessionId) + ":" + name, limit, windowMs);
  if (result.ok) return null;
  return jsonError(429, "Too many requests. Please slow down and try again in a moment.", {
    code: "rate_limited",
    retryAfter: result.retryAfter,
  });
}

/** Blocks cross-site form/fetch submissions for mutating routes. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser client (curl, tests) - no ambient cookie authority
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function readJson<T = unknown>(req: Request): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  try {
    const data = (await req.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false, response: jsonError(400, "Request body must be valid JSON.", { code: "invalid_json" }) };
  }
}

const DB_HINT = "We couldn't reach the database just now. Please try again.";

export function friendlyError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof AiError) return error.userMessage;
  const message = error instanceof Error ? error.message : "";
  if (/supabase|postgrest|fetch failed|ENOTFOUND|ECONNREFUSED|relation .* does not exist|invalid api key/i.test(message)) {
    return DB_HINT;
  }
  return fallback;
}

export function logServerError(scope: string, error: unknown) {
  console.error(`[${scope}]`, error instanceof Error ? `${error.name}: ${error.message}` : error);
}
