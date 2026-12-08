import { cookies } from "next/headers";

export async function getSessionId(): Promise<string> {
  const c = await cookies();
  return c.get("ns_session")?.value ?? "anonymous";
}