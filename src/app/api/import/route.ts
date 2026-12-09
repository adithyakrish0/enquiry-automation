import { NextResponse } from "next/server";
import { cleanCsv } from "@/lib/csv";
import { createLeadsBulk, ensureSession, existingContacts } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { seedDemoLeads } from "@/lib/seedDemo";
import { enforceRateLimit, friendlyError, isSameOrigin, jsonError, logServerError } from "@/lib/http";

export const dynamic = "force-dynamic";
const MAX_BYTES = 2 * 1024 * 1024;

export async function POST(req: Request) {
  const sessionId = await getSessionId();
  const limited = enforceRateLimit(req, sessionId, "import", 3, 60_000);
  if (limited) return limited;
  if (!isSameOrigin(req)) return jsonError(403, "Cross-site request blocked.", { code: "bad_origin" });

  let csvText = "";
  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (file && typeof file !== "string") {
        if (file.size > MAX_BYTES) return jsonError(413, "That file is larger than 2 MB. Split it into smaller files.", { code: "file_too_large" });
        csvText = await file.text();
      } else {
        csvText = String(formData.get("text") ?? "");
      }
    } else {
      const body = (await req.json().catch(() => null)) as { text?: string } | null;
      csvText = String(body?.text ?? "");
    }
  } catch {
    return jsonError(400, "Could not read the uploaded CSV.", { code: "bad_upload" });
  }

  if (!csvText.trim()) return jsonError(400, "Paste CSV text or choose a CSV file first.", { code: "empty_csv" });
  if (csvText.length > MAX_BYTES) return jsonError(413, "That CSV is larger than 2 MB. Split it into smaller files.", { code: "file_too_large" });

  try {
    await seedDemoLeads().catch(() => undefined);
    await ensureSession(sessionId);
    const contacts = await existingContacts(sessionId);
    const { rows, report, createdDates } = cleanCsv(csvText, {
      existingEmails: contacts.emails,
      existingPhones: contacts.phones,
    });

    if (report.total === 0) {
      return jsonError(400, "No data rows found. The CSV needs a header row (name, email, country, course...) and at least one row.", {
        code: "no_rows",
        details: report,
      });
    }

    const payload = rows.map((row, index) => ({
      ...row,
      sessionId,
      isDemo: false,
      createdAt: createdDates[index] ?? undefined,
    }));
    const imported = await createLeadsBulk(payload);
    report.imported = imported;

    return NextResponse.json({ report }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logServerError("import", error);
    return jsonError(503, friendlyError(error), { code: "import_failed" });
  }
}
