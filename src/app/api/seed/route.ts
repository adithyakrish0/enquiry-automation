import { NextResponse } from "next/server";
import { seedDemoLeads } from "@/lib/seedDemo";
import { getSessionId } from "@/lib/session";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Idempotent demo seeding; `{ reset: true }` rebuilds the demo set (never touches user leads). */
export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "seed", 3, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  const body = await readJson<{ reset?: boolean }>(req);
  const reset = body.ok && body.data?.reset === true;

  try {
    const result = await seedDemoLeads(reset);
    return NextResponse.json(result);
  } catch (error) {
    logServerError("seed", error);
    return jsonError(503, friendlyError(error, "Demo data could not be prepared."), { code: "seed_failed" });
  }
}
