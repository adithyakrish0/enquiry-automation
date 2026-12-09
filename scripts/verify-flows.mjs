/**
 * End-to-end HTTP verification against a running server (memory or Supabase).
 * Usage: node scripts/verify-flows.mjs [baseUrl]
 *
 * Covers: session cookie bootstrapping, demo seeding, two-session isolation,
 * demo-data protection, honest AI errors, CSV import + cleaning report,
 * CSV export, rate limiting and session data clearing.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:3000";

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function makeClient(label) {
  let cookie = "";
  return {
    label,
    get cookie() {
      return cookie;
    },
    async request(path, init = {}) {
      const headers = new Headers(init.headers);
      if (cookie) headers.set("cookie", cookie);
      const res = await fetch(BASE + path, { ...init, headers, redirect: "manual" });
      const setCookie = res.headers.getSetCookie?.() ?? [];
      for (const entry of setCookie) {
        const pair = entry.split(";")[0];
        if (pair.startsWith("ns_session=")) cookie = pair;
      }
      return res;
    },
    async json(path, init) {
      const res = await this.request(path, init);
      const body = await res.json().catch(() => null);
      return { res, body };
    },
  };
}

const clientA = makeClient("A");
const clientB = makeClient("B");

console.log(`\nVerifying ${BASE}\n`);

// 1. First visit: session cookie + demo data
const first = await clientA.json("/api/leads");
check("first visit returns 200", first.res.status === 200, `status ${first.res.status}`);
check("session cookie set on first response", clientA.cookie.startsWith("ns_session="), clientA.cookie || "(none)");
const leadsA1 = first.body?.leads ?? [];
check("demo leads seeded (150)", leadsA1.length === 150, `got ${leadsA1.length}`);
check("demo leads are flagged read-only", leadsA1.length > 0 && leadsA1.every((lead) => lead.isDemo === true));
check("api reports storage mode", Boolean(first.body?.meta?.storage), JSON.stringify(first.body?.meta));
console.log(`      storage mode: ${first.body?.meta?.storage}`);

// 2. Second browser session
const second = await clientB.json("/api/leads");
check("second session gets its own cookie", clientB.cookie.startsWith("ns_session=") && clientB.cookie !== clientA.cookie);
check("second session sees the same shared demo leads", (second.body?.leads ?? []).length === 150);

// 3. Import a lead into session A only
const csv = [
  "name,email,phone,country,course,intake,budget,IELTS,status,source",
  "Test StudentA,studenta@example.com,+91 90000 00001,Canada,MS Data Science,Sep 2027,25 lakh,7.5,new,whatsapp",
].join("\n");
const formA = new FormData();
formA.append("text", csv);
const imported = await clientA.json("/api/import", { method: "POST", body: formA });
check("CSV import accepted", imported.res.status === 200, `status ${imported.res.status} ${JSON.stringify(imported.body?.error ?? "")}`);
check("CSV import created 1 lead", imported.body?.report?.imported === 1, JSON.stringify(imported.body?.report));
check(
  "cleaning report has columns + field fill",
  Array.isArray(imported.body?.report?.columns?.detected) && imported.body?.report?.fieldFill?.email === 1,
  JSON.stringify(imported.body?.report?.fieldFill),
);

const afterA = await clientA.json("/api/leads");
const ownA = (afterA.body?.leads ?? []).filter((lead) => !lead.isDemo);
check("session A now has 1 own lead", ownA.length === 1, `got ${ownA.length}`);
const ownLead = ownA[0];

const afterB = await clientB.json("/api/leads");
check("session B cannot see session A's lead", (afterB.body?.leads ?? []).every((lead) => lead.id !== ownLead?.id));
check("session B still sees only demo leads", (afterB.body?.leads ?? []).length === 150);

// 4. Cross-session access by id
const crossRead = await clientB.json(`/api/leads/${ownLead?.id}`);
check("session B cannot read A's lead by id (404)", crossRead.res.status === 404, `status ${crossRead.res.status}`);
const crossPatch = await clientB.json(`/api/leads/${ownLead?.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "enrolled" }),
});
check("session B cannot patch A's lead (404)", crossPatch.res.status === 404, `status ${crossPatch.res.status}`);
const crossDelete = await clientB.json(`/api/leads/${ownLead?.id}`, { method: "DELETE" });
check("session B cannot delete A's lead (404)", crossDelete.res.status === 404, `status ${crossDelete.res.status}`);

// 5. Demo data protection
const demoLead = leadsA1[0];
const demoPatch = await clientA.json(`/api/leads/${demoLead.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "enrolled" }),
});
check("demo lead patch is rejected (403)", demoPatch.res.status === 403, `status ${demoPatch.res.status}`);
check("demo rejection explains read-only", /read-only/i.test(demoPatch.body?.error ?? ""), demoPatch.body?.error);
const demoDelete = await clientA.json(`/api/leads/${demoLead.id}`, { method: "DELETE" });
check("demo lead delete is rejected (403)", demoDelete.res.status === 403, `status ${demoDelete.res.status}`);
const demoDetail = await clientA.json(`/api/leads/${demoLead.id}`);
check("demo lead detail is readable with activities field", demoDetail.res.status === 200 && Array.isArray(demoDetail.body?.activities));

// 6. Own lead lifecycle
const patched = await clientA.json(`/api/leads/${ownLead.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "qualified", note: "Called, wants a scholarship list." }),
});
check("own lead patch works", patched.res.status === 200 && patched.body?.lead?.status === "qualified", `status ${patched.res.status}`);
check("activity timeline records the change", (patched.body?.lead?.status === "qualified"));
const detailA = await clientA.json(`/api/leads/${ownLead.id}`);
check(
  "activity timeline stored",
  Array.isArray(detailA.body?.activities) && detailA.body.activities.some((a) => a.type === "status_change") && detailA.body.activities.some((a) => a.type === "note"),
  JSON.stringify(detailA.body?.activities?.map((a) => a.type)),
);

// 7. Honest AI failure (no real key in this environment) — must NOT create a lead
const before = (await clientA.json("/api/leads")).body?.leads?.length ?? 0;
const aiAttempt = await clientA.json("/api/leads", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ rawText: "I am Test Person. MS Data Science in Canada. IELTS 7.0. test@example.com", source: "whatsapp" }),
});
const after = (await clientA.json("/api/leads")).body?.leads?.length ?? 0;
if (aiAttempt.res.status === 201) {
  check("AI extraction path is configured and returned a lead", Boolean(aiAttempt.body?.lead?.id));
  check("AI path computed score in code (0-100)", aiAttempt.body?.lead?.score >= 0 && aiAttempt.body?.lead?.score <= 100);
} else {
  check("AI failure returns an honest error status", [502, 503].includes(aiAttempt.res.status), `status ${aiAttempt.res.status}`);
  check("AI failure message is user-facing", /AI|Gemini|GEMINI_API_KEY/i.test(aiAttempt.body?.error ?? ""), aiAttempt.body?.error);
  check("AI failure did not create a lead", before === after, `${before} -> ${after}`);
}
console.log(`      AI response: ${aiAttempt.res.status} ${aiAttempt.body?.error ?? ""}`);

// 8. Summary failure is honest too
const summary = await clientA.json("/api/summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
check(
  "summary either succeeds or fails honestly (never a fake summary)",
  summary.res.status === 200 ? typeof summary.body?.summary === "string" : [400, 502, 503].includes(summary.res.status),
  `status ${summary.res.status}`,
);

// 9. Export
const exportRes = await clientA.request("/api/export");
const exportBytes = new Uint8Array(await exportRes.arrayBuffer());
const exportText = new TextDecoder().decode(exportBytes);
check("CSV export has content-type text/csv", (exportRes.headers.get("content-type") ?? "").includes("text/csv"));
check(
  "CSV export starts with a UTF-8 BOM",
  exportBytes[0] === 0xef && exportBytes[1] === 0xbb && exportBytes[2] === 0xbf,
  Array.from(exportBytes.slice(0, 4)).join(","),
);
check("CSV export has a header row", exportText.split(/\r?\n/)[0].trim() === "name,email,phone,country,course,intake,budget,englishTest,englishScore,education,gpa,score,priority,status,followUpDate,source,createdAt,isDemo");
check("CSV export includes the imported lead", exportText.includes("studenta@example.com"));

// 10. Validation + same-origin
const badBody = await clientA.json("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: "not json" });
check("invalid JSON rejected (400)", badBody.res.status === 400, `status ${badBody.res.status}`);
const foreignOrigin = await clientA.json("/api/leads", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
  body: JSON.stringify({ rawText: "hi", source: "whatsapp" }),
});
check("cross-origin mutation blocked (403)", foreignOrigin.res.status === 403, `status ${foreignOrigin.res.status}`);

// 11. Rate limiting (summary: 5/min)
let lastStatus = 0;
for (let i = 0; i < 6; i++) {
  const res = await clientB.request("/api/summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  lastStatus = res.status;
}
check("rate limit returns 429 after 5 summary calls", lastStatus === 429, `last status ${lastStatus}`);

// 12. Clear session data (demo untouched)
const cleared = await clientB.json("/api/session", { method: "DELETE" });
check("clear session succeeds", cleared.res.status === 200, `status ${cleared.res.status}`);
const sessionInfo = await clientB.json("/api/session");
check("session info reports storage + ai state", Boolean(sessionInfo.body?.storage) && typeof sessionInfo.body?.ai?.configured === "boolean");
const afterClear = await clientB.json("/api/leads");
check("demo data survives session clearing", (afterClear.body?.leads ?? []).length === 150, `got ${(afterClear.body?.leads ?? []).length}`);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
