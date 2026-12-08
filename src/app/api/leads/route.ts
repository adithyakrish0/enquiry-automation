import { NextResponse } from "next/server";
import { z } from "zod";
import { ProcessEnquirySchema, sanitizePastedText } from "@/lib/validation";
import { processEnquiry } from "@/lib/ai";
import { createLead, listLeads, ensureSession, cleanupExpired } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  await ensureSession(sessionId);
  await cleanupExpired().catch(() => {});
  const rl = rateLimit(clientKey(req, sessionId) + ":leads:get", 60, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  // auto-seed demo leads once
  try {
    const { seedDemoLeads } = await import("@/lib/seedDemo");
    await seedDemoLeads();
  } catch (e) { console.error("seed failed", e); }
  const leads = await listLeads(sessionId);
  return NextResponse.json({ leads });
}

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  await ensureSession(sessionId);
  const rl = rateLimit(clientKey(req, sessionId) + ":leads:post", 20, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const parsed = ProcessEnquirySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });

  const { rawText, source } = parsed.data;
  const cleaned = sanitizePastedText(rawText);

  const { data: extracted, usedFallback } = await processEnquiry(cleaned, source);

  const followUp = new Date(Date.now() + extracted.followUpDays * 86400000).toISOString().slice(0, 10);
  const lead = await createLead({
    sessionId,
    source,
    rawText: cleaned,
    ...extracted,
    followUpDate: followUp,
  });

  const { addActivity } = await import("@/lib/db");
  await addActivity(lead.id, sessionId, "ai_processed", usedFallback ? "Heuristic fallback used (Gemini unavailable)." : "Gemini extracted lead record, scored and drafted reply.");

  return NextResponse.json({ lead, usedFallback });
}