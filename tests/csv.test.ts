import { describe, expect, it } from "vitest";
import { CSV_MAX_ROWS } from "@/lib/validation";
import { buildCsv, cleanCsv } from "@/lib/csv";
import type { Lead } from "@/lib/types";

const NOW = new Date("2026-06-01T00:00:00Z");

const CSV = [
  "Student Name,Email Address,Mobile,Destination,Programme,Intake,Budget,IELTS,Score,Qualification,CGPA,Status,Channel,Remarks",
  'Priya Sharma,PRIYA@EXAMPLE.COM,+91 98765 43210,united kingdom,MBA,september 2027,25 lakh,IELTS,7.5,B.Tech CSE,8.2,Qualified,WhatsApp,"Wants scholarship"',
  "Rahul Verma,rahul@example.com,,canada,MS Data Science,Jan 2027,20 lakh,,,B.Com,7.1,Enrolled,Email,",
  "Priya Sharma,PRIYA@EXAMPLE.COM,+91 98765 43210,UK,MBA,Sep 2027,25 lakh,IELTS,7.5,B.Tech CSE,8.2,New,whatsapp,Duplicate row",
  ",,,,MS Finance,Sep 2027,,,,,,,,",
  "Meera Joshi,meera@example.com,+91 98123 45678,new zealand,Design,Feb 2027,18 lakh,IELTS,6.5,12th,88%,Alien status,Instagram,",
].join("\n");

describe("csv cleaning", () => {
  it("detects aliased columns and reports them", () => {
    const { report } = cleanCsv(CSV, { now: NOW });
    expect(report.columns.detected).toContain("name");
    expect(report.columns.detected).toContain("countryInterested");
    expect(report.columns.detected).toContain("englishScore");
    expect(report.columns.detected).toContain("notes");
  });

  it("cleans values, computes score in code and skips duplicates/empty rows", () => {
    const { rows, report } = cleanCsv(CSV, { now: NOW });
    expect(report.total).toBe(5);
    expect(report.imported).toBe(3);
    expect(report.duplicates).toBe(1);
    expect(report.skipped).toBe(2);

    const priya = rows[0];
    expect(priya.email).toBe("priya@example.com");
    expect(priya.countryInterested).toBe("UK");
    expect(priya.intake).toBe("Sep 2027");
    expect(priya.englishTest).toBe("IELTS");
    expect(priya.englishScore).toBe("7.5");
    expect(priya.status).toBe("qualified");
    expect(priya.source).toBe("whatsapp");
    expect(priya.score).toBeGreaterThan(70);
    expect(["hot", "warm", "cold"]).toContain(priya.priority);
    expect(priya.followUpDate.startsWith("2026-06")).toBe(true);

    const rahul = rows[1];
    expect(rahul.status).toBe("enrolled");
    expect(rahul.englishTest).toBe("");
  });

  it("warns about unmapped / invalid values and de-duplicates against existing leads", () => {
    const { rows, report } = cleanCsv(CSV, {
      now: NOW,
      existingEmails: new Set(["priya@example.com"]),
    });
    expect(rows.map((row) => row.name)).toEqual(["Rahul Verma", "Meera Joshi"]);
    expect(report.duplicates).toBe(2);
    const meera = rows.find((row) => row.name === "Meera Joshi")!;
    expect(meera.status).toBe("new");
    expect(report.warnings.some((warning) => warning.row === 6 && /status/i.test(warning.field))).toBe(true);
  });

  it("caps rows and flags truncation", () => {
    const header = "name,email\n";
    const body = Array.from({ length: CSV_MAX_ROWS + 5 }, (_, index) => `Lead ${index},lead${index}@example.com`).join("\n");
    const { rows, report } = cleanCsv(header + body, { now: NOW });
    expect(rows.length).toBe(CSV_MAX_ROWS);
    expect(report.truncated).toBe(true);
    expect(report.imported).toBe(CSV_MAX_ROWS);
  });
});

describe("csv export", () => {
  const lead: Lead = {
    id: "1",
    source: "whatsapp",
    rawText: "",
    name: 'Priya "P" Sharma',
    email: "priya@example.com",
    phone: "+91 98765 43210",
    countryInterested: "Canada",
    courseInterested: "MS, Data Science",
    intake: "Sep 2027",
    budget: "25 lakh",
    englishTest: "IELTS",
    englishScore: "7.5",
    educationLevel: "B.Tech",
    gpa: "8.2",
    notes: "",
    score: 88,
    priority: "hot",
    status: "qualified",
    draftedReply: "",
    followUpDate: "2026-06-06",
    isDemo: false,
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };

  it("writes a BOM, quoted cells and escapes quotes", () => {
    const csv = buildCsv([lead]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Priya ""P"" Sharma"');
    expect(csv).toContain('"MS, Data Science"');
    expect(csv.split("\r\n")[0]).toContain("name,email,phone");
  });

  it("neutralises spreadsheet formula injection", () => {
    const csv = buildCsv([{ ...lead, name: "=HYPERLINK(\"http://evil\")" }]);
    expect(csv).toContain('"\'=HYPERLINK');
  });
});
