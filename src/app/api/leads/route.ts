import { NextResponse } from "next/server";
import { ProcessEnquirySchema, sanitizePastedText } from "@/lib/validation";
import { AiError, extractLead } from "@/lib/ai";
import { addActivity, createLead, ensureSession, listLeads, storageMode } from "@/lib/db";
import { seedDemoLeads } from "@/lib/seedDemo";
import { getSessionId } from "@/lib/session";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError, readJson } from "@/lib/http";
import { scoringFor } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "leads:list", 120, 60_000);
  if (limited) return limited;

  try {
    await ensureSession(sessionId);
    let seeded = false;
    try {
      const seed = await seedDemoLeads();
      seeded = seed.seeded;
    } catch (error) {
      // A seed failure must not hide the rest of the app, but it is reported to the client.
      logServerError("leads:seed", error);
    }
    const leads = await listLeads(sessionId);
    return NextResponse.json(
      {
        leads,
        meta: {
          storage: storageMode(),
          demoLeads: leads.filter((lead) => lead.isDemo).length,
          seeded,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("leads:list", error);
    return jsonError(503, friendlyError(error), { code: "storage_unavailable" });
  }
}

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "leads:create", 20, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  const body = await readJson(req);
  if (!body.ok) return body.response;

  const parsed = ProcessEnquirySchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(400, "Please check the enquiry details and try again.", {
      code: "invalid_input",
      details: parsed.error.flatten(),
    });
  }

  const { rawText, source, counsellorName } = parsed.data;
  const cleaned = sanitizePastedText(rawText);

  try {
    await ensureSession(sessionId);
    const extracted = await extractLead(cleaned, source, counsellorName);
    // Score, priority and follow-up are computed in code - never trusted from the model.
    const scoring = scoringFor({ ...extracted, rawText: cleaned });

    const lead = await createLead({
      sessionId,
      source,
      rawText: cleaned,
      ...extracted,
      score: scoring.score,
      priority: scoring.priority,
      followUpDate: scoring.followUpDate,
      isDemo: false,
    });

    await addActivity(
      lead.id,
      sessionId,
      "ai_processed",
      `Gemini extracted the enquiry, the app scored it ${scoring.score}/100 (${scoring.priority}) and drafted a reply.`,
    );

    return NextResponse.json({ lead, ai: { provider: "gemini", fields: "extracted" } }, { status: 201 });
  } catch (error) {
    if (error instanceof AiError) {
      logServerError("leads:ai", error);
      const status = error.code === "not_configured" ? 503 : 502;
      return jsonError(status, error.userMessage, { code: error.code });
    }
    logServerError("leads:create", error);
    return jsonError(503, friendlyError(error), { code: "create_failed" });
  }
}
