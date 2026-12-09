import { cookies, headers } from "next/headers";

export const SESSION_COOKIE = "ns_session";
export const SESSION_HEADER = "x-ns-session";
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Session ids end up inside PostgREST filters, so only accept canonical UUIDs. */
export function isSessionId(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function newSessionId(): string {
  return crypto.randomUUID();
}

/**
 * Resolves the anonymous browser session. `proxy.ts` always injects the
 * `x-ns-session` header, so this is stable from the very first request.
 * Falls back to `anonymous` when the proxy is bypassed (e.g. direct handler call).
 */
export async function getSessionId(): Promise<string> {
  const h = await headers();
  const fromHeader = h.get(SESSION_HEADER);
  if (isSessionId(fromHeader)) return fromHeader;
  const fromCookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (isSessionId(fromCookie)) return fromCookie;
  return "anonymous";
}

export function sessionExpiry(from: number = Date.now()): number {
  return from + SESSION_TTL_MS;
}
