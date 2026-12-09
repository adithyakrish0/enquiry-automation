import { NextResponse } from "next/server";
import { LeadPatchSchema } from "@/lib/validation";
import { deleteLead, getLead, listActivities, updateLead } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "lead:get", 120, 60_000);
  if (limited) return limited;

  try {
    const lead = await getLead(id, sessionId);
    if (!lead) return jsonError(404, "That lead could not be found (it may have expired).", { code: "not_found" });
    const activities = await listActivities(id);
    return NextResponse.json({ lead, activities }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logServerError("lead:get", error);
    return jsonError(503, friendlyError(error), { code: "storage_unavailable" });
  }
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "lead:patch", 40, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  const body = await readJson(req);
  if (!body.ok) return body.response;
  const parsed = LeadPatchSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(400, "Those changes aren't valid. Please review the fields.", {
      code: "invalid_input",
      details: parsed.error.flatten(),
    });
  }
  const patch = parsed.data;
  if (Object.keys(patch).length === 0) return jsonError(400, "No fields to update.", { code: "empty_patch" });

  try {
    if (patch.replySent) patch.status = patch.status ?? "contacted";
    const result = await updateLead(id, sessionId, patch);
    if (!result.ok) {
      if (result.reason === "protected") {
        return jsonError(403, "Demo leads are read-only. Create your own enquiry to edit a lead.", { code: "demo_read_only" });
      }
      return jsonError(404, "That lead could not be found.", { code: "not_found" });
    }
    return NextResponse.json({ lead: result.lead });
  } catch (error) {
    logServerError("lead:patch", error);
    return jsonError(503, friendlyError(error), { code: "update_failed" });
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "lead:delete", 20, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  try {
    const result = await deleteLead(id, sessionId);
    if (!result.ok) {
      if (result.reason === "protected") {
        return jsonError(403, "Demo leads are read-only and can't be deleted.", { code: "demo_read_only" });
      }
      return jsonError(404, "That lead could not be found.", { code: "not_found" });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("lead:delete", error);
    return jsonError(503, friendlyError(error), { code: "delete_failed" });
  }
}
