import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_HEADER, isSessionId, newSessionId } from "@/lib/session";

/**
 * Anonymous per-browser session.
 *
 * The cookie is set on the response *and* injected into the forwarded request
 * (header + cookie), so the very first page load already has a session id.
 * Previously only the response cookie was set, so the first request of every
 * browser shared the literal session id "anonymous".
 */
export function proxy(req: NextRequest) {
  const existing = req.cookies.get(SESSION_COOKIE)?.value;
  const sessionId = isSessionId(existing) ? existing : newSessionId();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(SESSION_HEADER, sessionId);
  if (sessionId !== existing) {
    const cookieHeader = req.headers.get("cookie");
    requestHeaders.set(
      "cookie",
      cookieHeader ? `${cookieHeader}; ${SESSION_COOKIE}=${sessionId}` : `${SESSION_COOKIE}=${sessionId}`,
    );
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  if (sessionId !== existing) {
    res.cookies.set(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt)$).*)"],
};
