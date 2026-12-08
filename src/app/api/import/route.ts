import { NextResponse } from "next/server";
import { z } from "zod";
import { CsvRowSchema } from "@/lib/validation";
import { sanitizePastedText } from "@/lib/validation";
import { processEnquiry } from "@/lib/ai";
import { createLead, ensureSession } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";
import Papa from "papaparse";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  await ensureSession(sessionId);
  const rl = rateLimit(clientKey(req, sessionId) + ":import", 5, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const formData = await req.formData().catch(() => null);
  let csvText = "";
  if (formData) {
    const file = formData.get("file");
    if (file && typeof file !== "string") csvText = await (file as File).text();
    else csvText = String(formData.get("text") ?? "");
  } else {
    const body = await req.json().catch(() => ({}));
    csvText = String(body.text ?? "");
  }

  const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true });
  const rows = parsed.data as any[];
  const report = { total: rows.length, imported: 0, skipped: 0, errors: [] as string[] };
  const created: any[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const v = CsvRowSchema.safeParse(row);
    if (!v.success) { report.skipped++; report.errors.push(`Row ${i + 2}: invalid`); continue; }
    // Build a text blob and run through AI for cleaning
    const lines = Object.entries(row).map(([k, val]) => `${k}: ${val}`).join("\n");
    const cleaned = sanitizePastedText(lines);
    try {
      const { data: extracted } = await processEnquiry(cleaned, "web_form");
      const followUp = new Date(Date.now() + extracted.followUpDays * 86400000).toISOString().slice(0, 10);
      const lead = await createLead({
        sessionId,
        source: "web_form",
        rawText: cleaned,
        ...extracted,
        followUpDate: followUp,
      });
      created.push(lead);
      report.imported++;
    } catch (e: any) {
      report.skipped++;
      report.errors.push(`Row ${i + 2}: ${e?.message ?? "failed"}`);
    }
  }

  return NextResponse.json({ report, created });
}