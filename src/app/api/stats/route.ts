import { NextResponse } from "next/server";
import { listLeads } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":stats", 60, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const leads = await listLeads(sessionId);
  const total = leads.length;
  const byStatus: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  const byCountry: Record<string, number> = {};
  let hot = 0, warm = 0, cold = 0, overdue = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const l of leads) {
    byStatus[l.status] = (byStatus[l.status] || 0) + 1;
    byPriority[l.priority] = (byPriority[l.priority] || 0) + 1;
    if (l.countryInterested) byCountry[l.countryInterested] = (byCountry[l.countryInterested] || 0) + 1;
    if (l.priority === "hot") hot++;
    if (l.priority === "warm") warm++;
    if (l.priority === "cold") cold++;
    if (l.followUpDate && l.followUpDate < today && !["enrolled", "lost"].includes(l.status)) overdue++;
  }
  const enrolled = byStatus.enrolled || 0;
  const conversion = total ? Math.round((enrolled / total) * 100) : 0;
  const avgScore = total ? Math.round(leads.reduce((a, l) => a + l.score, 0) / total) : 0;
  return NextResponse.json({ total, byStatus, byPriority, byCountry, hot, warm, cold, overdue, enrolled, conversion, avgScore });
}