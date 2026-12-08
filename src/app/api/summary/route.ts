import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { listLeads } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":summary", 5, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const leads = await listLeads(sessionId);
  const agg = {
    total: leads.length,
    byStatus: {} as Record<string, number>,
    byCountry: {} as Record<string, number>,
    byPriority: {} as Record<string, number>,
    avgScore: leads.length ? Math.round(leads.reduce((a, l) => a + l.score, 0) / leads.length) : 0,
    enrolled: leads.filter((l) => l.status === "enrolled").length,
    overdue: leads.filter((l) => l.followUpDate && l.followUpDate < new Date().toISOString().slice(0, 10) && !["enrolled", "lost"].includes(l.status)).length,
  };
  for (const l of leads) {
    agg.byStatus[l.status] = (agg.byStatus[l.status] || 0) + 1;
    if (l.countryInterested) agg.byCountry[l.countryInterested] = (agg.byCountry[l.countryInterested] || 0) + 1;
    agg.byPriority[l.priority] = (agg.byPriority[l.priority] || 0) + 1;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const usable = apiKey && !/your-|placeholder|changeme|xxx/i.test(apiKey);
  if (!usable) return NextResponse.json({ summary: "AI summary unavailable (no valid GEMINI_API_KEY).", aggregated: agg });
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const prompt = `You are an analyst for a study-abroad consultancy. Given these aggregated lead stats (no personal data), write a 4-6 sentence executive summary highlighting pipeline health, top countries, conversion, and one actionable recommendation.\n\nStats: ${JSON.stringify(agg)}`;
    const res = await model.generateContent(prompt);
    return NextResponse.json({ summary: res.response.text(), aggregated: agg });
  } catch (e: any) {
    return NextResponse.json({ summary: "Summary generation failed.", error: e?.message, aggregated: agg }, { status: 500 });
  }
}