import { NextResponse } from "next/server";
import { listLeads } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":export", 10, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const leads = await listLeads(sessionId);
  const header = ["name","email","phone","country","course","intake","budget","englishTest","englishScore","education","gpa","score","priority","status","followUpDate","source","createdAt"];
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [header.join(",")];
  for (const l of leads) {
    lines.push([
      l.name, l.email, l.phone, l.countryInterested, l.courseInterested, l.intake, l.budget,
      l.englishTest, l.englishScore, l.educationLevel, l.gpa, l.score, l.priority, l.status,
      l.followUpDate, l.source, l.createdAt,
    ].map(esc).join(","));
  }
  const csv = lines.join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="leads-export.csv"`,
    },
  });
}