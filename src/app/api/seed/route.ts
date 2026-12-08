import { NextResponse } from "next/server";
import { seedDemoLeads } from "@/lib/seedDemo";
import { getSessionId } from "@/lib/session";
import { rateLimit, clientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const rl = rateLimit(clientKey(req, sessionId) + ":seed", 3, 60000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  try {
    const res = await seedDemoLeads();
    return NextResponse.json(res);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "seed failed" }, { status: 500 });
  }
}