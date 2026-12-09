import { NextResponse } from "next/server";
import { clearSession, ensureSession, sessionStats, storageMode } from "@/lib/db";
import { seedDemoLeads } from "@/lib/seedDemo";
import { aiStatus } from "@/lib/ai";
import { getSessionId } from "@/lib/session";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "session:get", 60, 60_000);
  if (limited) return limited;

  try {
    // Zero-setup: any first page that asks for session details gets demo data too.
    await seedDemoLeads().catch(() => undefined);
    await ensureSession(sessionId);
    const stats = await sessionStats(sessionId);
    return NextResponse.json(
      {
        sessionId,
        storage: storageMode(),
        ai: aiStatus(),
        ...stats,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("session:get", error);
    return jsonError(503, friendlyError(error), { code: "storage_unavailable" });
  }
}

/** Deletes only leads/activity owned by this browser session. Demo data is untouched. */
export async function DELETE(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "session:delete", 3, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  try {
    await clearSession(sessionId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("session:delete", error);
    return jsonError(503, friendlyError(error), { code: "clear_failed" });
  }
}
