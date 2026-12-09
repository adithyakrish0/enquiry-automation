import { NextResponse } from "next/server";
import { SummaryRequestSchema } from "@/lib/validation";
import { listLeads } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError, readJson } from "@/lib/http";
import { AiError, GEMINI_MODEL, summarizeStats } from "@/lib/ai";

export const dynamic = "force-dynamic";

export interface AggregatedStats {
  total: number;
  byStatus: Record<string, number>;
  byCountry: Record<string, number>;
  byPriority: Record<string, number>;
  avgScore: number;
  enrolled: number;
  overdue: number;
  conversion: number;
  followUpsDue: number;
  filters: { from?: string; to?: string; country?: string };
}

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "summary", 5, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  const body = await readJson<Record<string, unknown>>(req);
  if (!body.ok) return body.response;
  const parsed = SummaryRequestSchema.safeParse(body.data ?? {});
  if (!parsed.success) return jsonError(400, "Invalid summary filters.", { code: "invalid_input" });
  const { from, to, country } = parsed.data;

  try {
    const all = await listLeads(sessionId);
    const leads = all.filter((lead) => {
      if (country && lead.countryInterested !== country) return false;
      if (from && lead.createdAt.slice(0, 10) < from) return false;
      if (to && lead.createdAt.slice(0, 10) > to) return false;
      return true;
    });

    const today = new Date().toISOString().slice(0, 10);
    const aggregated: AggregatedStats = {
      total: leads.length,
      byStatus: {},
      byCountry: {},
      byPriority: {},
      avgScore: leads.length ? Math.round(leads.reduce((sum, lead) => sum + lead.score, 0) / leads.length) : 0,
      enrolled: 0,
      overdue: 0,
      conversion: 0,
      followUpsDue: 0,
      filters: { from, to, country },
    };
    for (const lead of leads) {
      aggregated.byStatus[lead.status] = (aggregated.byStatus[lead.status] ?? 0) + 1;
      aggregated.byPriority[lead.priority] = (aggregated.byPriority[lead.priority] ?? 0) + 1;
      if (lead.countryInterested) aggregated.byCountry[lead.countryInterested] = (aggregated.byCountry[lead.countryInterested] ?? 0) + 1;
      if (lead.status === "enrolled") aggregated.enrolled++;
      if (lead.followUpDate && lead.followUpDate <= today && !["enrolled", "lost"].includes(lead.status)) {
        aggregated.followUpsDue++;
        if (lead.followUpDate < today) aggregated.overdue++;
      }
    }
    aggregated.conversion = leads.length ? Math.round((aggregated.enrolled / leads.length) * 100) : 0;

    if (leads.length === 0) {
      return jsonError(400, "There are no leads in this filter yet - add an enquiry first.", { code: "no_data" });
    }

    const summary = await summarizeStats(aggregated as unknown as Record<string, unknown>);
    return NextResponse.json(
      { summary, aggregated, model: GEMINI_MODEL, generatedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AiError) {
      logServerError("summary:ai", error);
      return jsonError(error.code === "not_configured" ? 503 : 502, error.userMessage, { code: error.code });
    }
    logServerError("summary", error);
    return jsonError(503, friendlyError(error), { code: "summary_failed" });
  }
}
