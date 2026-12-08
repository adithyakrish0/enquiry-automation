import { NextResponse } from "next/server";
import { z } from "zod";
import { LeadPatchSchema } from "@/lib/validation";
import { getLead, updateLead, deleteLead, listActivities } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(_req, sessionId) + ":lead:get", 60, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const lead = await getLead(id, sessionId);
  if (!lead) return NextResponse.json({ error: "not found" }, { status: 404 });
  const activities = await listActivities(id);
  return NextResponse.json({ lead, activities });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":lead:patch", 30, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const parsed = LeadPatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });

  const patch = parsed.data;
  if (patch.status === undefined && patch.note === undefined && patch.replySent === undefined && Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const lead = await updateLead(id, sessionId, patch);
  if (!lead) return NextResponse.json({ error: "not found or protected" }, { status: 404 });
  return NextResponse.json({ lead });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":lead:delete", 20, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const ok = await deleteLead(id, sessionId);
  if (!ok) return NextResponse.json({ error: "not found or protected" }, { status: 404 });
  return NextResponse.json({ ok: true });
}