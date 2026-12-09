import { NextResponse } from "next/server";
import { buildCsv } from "@/lib/csv";
import { listLeads } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { seedDemoLeads } from "@/lib/seedDemo";
import { enforceRateLimit, friendlyError, jsonError, logServerError } from "@/lib/http";
import { STATUS_ORDER } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "export", 10, 60_000);
  if (limited) return limited;

  try {
    await seedDemoLeads().catch(() => undefined);
    const leads = await listLeads(sessionId);
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const filtered = status && STATUS_ORDER.includes(status as never) ? leads.filter((lead) => lead.status === status) : leads;
    const csv = buildCsv(filtered);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="northstar-leads-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    logServerError("export", error);
    return jsonError(503, friendlyError(error), { code: "export_failed" });
  }
}
