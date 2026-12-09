import Papa from "papaparse";
import type { Lead, LeadSource, LeadStatus } from "./types";
import { SOURCE_LABELS, SOURCE_ORDER, STATUS_LABELS, STATUS_ORDER } from "./types";
import {
  ENGLISH_TESTS,
  canonicalCountry,
  canonicalEnglishTest,
  collapse,
  normalizeEmail,
  normalizeEnglishScore,
  normalizeIntake,
  normalizePhone,
} from "./normalize";
import { computeScore, followUpDate, followUpDays, priorityFromScore } from "./scoring";
import { CSV_MAX_ROWS, sanitizePastedText } from "./validation";

export interface ImportRow {
  name: string;
  email: string;
  phone: string;
  countryInterested: string;
  courseInterested: string;
  intake: string;
  budget: string;
  englishTest: string;
  englishScore: string;
  educationLevel: string;
  gpa: string;
  notes: string;
  rawText: string;
  status: LeadStatus;
  source: LeadSource;
  score: number;
  priority: "hot" | "warm" | "cold";
  followUpDate: string;
}

export interface ImportReport {
  total: number;
  imported: number;
  skipped: number;
  duplicates: number;
  truncated: boolean;
  columns: { detected: string[]; ignored: string[]; missing: string[] };
  errors: { row: number; reason: string }[];
  warnings: { row: number; field: string; message: string }[];
  fieldFill: Record<string, number>;
}

const HEADER_ALIASES: Record<string, string[]> = {
  name: ["name", "fullname", "studentname", "student", "candidate", "contactname"],
  email: ["email", "emailaddress", "mail", "e-mail", "emailid"],
  phone: ["phone", "mobile", "phonenumber", "contactnumber", "whatsapp", "cell", "contactno", "telephone"],
  countryInterested: ["country", "destination", "countryinterested", "targetcountry", "preferredcountry"],
  courseInterested: ["course", "program", "programme", "courseinterested", "degree", "degreeprogram", "subject"],
  intake: ["intake", "intakeyear", "intakemonth", "startdate", "batch", "session"],
  budget: ["budget", "budgetrange", "funds", "fee", "budgetinr"],
  englishTest: ["englishtest", "test", "exam", "proficiency", "examname"],
  englishScore: ["englishscore", "ieltsscore", "testscore", "band", "score"],
  educationLevel: ["education", "educationlevel", "qualification", "highestqualification", "degreelevel"],
  gpa: ["gpa", "cgpa", "percentage", "marks", "percentageormarks"],
  notes: ["notes", "note", "comments", "remarks", "message", "enquiry"],
  status: ["status", "stage", "pipelinestatus"],
  source: ["source", "channel", "leadsource"],
  createdAt: ["createdat", "created", "date", "enquirydate", "createdon"],
};

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapHeaders(headers: string[]): { map: Record<string, string>; detected: string[]; ignored: string[] } {
  const map: Record<string, string> = {};
  const ignored: string[] = [];
  for (const header of headers) {
    const key = normalizeHeader(header);
    const field = Object.keys(HEADER_ALIASES).find((candidate) =>
      HEADER_ALIASES[candidate].some((alias) => normalizeHeader(alias) === key),
    );
    if (field && !map[field]) map[field] = header;
    else if (!field) ignored.push(header);
  }
  return { map, detected: Object.keys(map), ignored };
}

function parseStatus(value: string): { status: LeadStatus; warning?: string } {
  const key = collapse(value, 40).toLowerCase();
  if (!key) return { status: "new" };
  const match = STATUS_ORDER.find((s) => s === key || STATUS_LABELS[s].toLowerCase() === key);
  if (match) return { status: match };
  if (/^enquir|^inquir|^open|^prospect/.test(key)) return { status: "new", warning: `"${value}" mapped to New` };
  return { status: "new", warning: `unknown status "${value}" - defaulted to New` };
}

function parseSource(value: string): { source: LeadSource; warning?: string } {
  const key = collapse(value, 40).toLowerCase();
  if (!key) return { source: "web_form" };
  const direct = SOURCE_ORDER.find((s) => s === key || SOURCE_LABELS[s].toLowerCase() === key);
  if (direct) return { source: direct };
  if (/whats/.test(key)) return { source: "whatsapp" };
  if (/mail/.test(key)) return { source: "email" };
  if (/phone|call/.test(key)) return { source: "phone" };
  if (/walk|office|visit/.test(key)) return { source: "walk_in" };
  if (/web|form|site|instagram|facebook|linkedin|ads?/.test(key)) return { source: "web_form" };
  return { source: "web_form", warning: `unknown source "${value}" - defaulted to Web form` };
}

function parseDate(value: string): Date | null {
  const text = collapse(value, 40);
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00.000Z`);
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(Number(dmy[3]), month - 1, day));
    }
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface CleanCsvOptions {
  existingEmails?: Set<string>;
  existingPhones?: Set<string>;
  now?: Date;
}

/**
 * Deterministically cleans CSV rows: header aliasing, value repair, validation,
 * de-duplication, scoring in code and a per-row cleaning report.
 */
export function cleanCsv(csvText: string, options: CleanCsvOptions = {}): { rows: ImportRow[]; report: ImportReport; createdDates: (string | null)[] } {
  const now = options.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const parsed = Papa.parse<Record<string, string>>(csvText, { header: true, skipEmptyLines: "greedy" });
  const headers = (parsed.meta.fields ?? []).filter(Boolean);
  const { map, detected, ignored } = mapHeaders(headers);
  // A column literally named "IELTS"/"TOEFL"/... holds that test's score.
  const testHeader = headers.find((header) => {
    const test = canonicalEnglishTest(header);
    return ENGLISH_TESTS.includes(test as (typeof ENGLISH_TESTS)[number]) && normalizeHeader(header) === test.toLowerCase();
  });

  const report: ImportReport = {
    total: 0,
    imported: 0,
    skipped: 0,
    duplicates: 0,
    truncated: false,
    columns: { detected, ignored, missing: Object.keys(HEADER_ALIASES).filter((f) => !detected.includes(f)) },
    errors: [],
    warnings: [],
    fieldFill: {},
  };

  for (const error of parsed.errors.slice(0, 10)) {
    // Papa Parse reports a 0-based data-row index; the report shows file line numbers.
    const line = typeof error.row === "number" ? error.row + 2 : 0;
    report.warnings.push({ row: line, field: "csv", message: error.message });
  }

  const rawRows = (parsed.data ?? []).filter((row) => Object.values(row ?? {}).some((v) => collapse(v, 200)));
  report.total = rawRows.length;
  if (rawRows.length > CSV_MAX_ROWS) {
    report.truncated = true;
    report.warnings.push({
      row: 0,
      field: "csv",
      message: `Only the first ${CSV_MAX_ROWS} of ${rawRows.length} rows were imported. Split the file and import the rest.`,
    });
  }

  const emails = new Set(options.existingEmails ?? []);
  const phones = new Set(options.existingPhones ?? []);
  const rows: ImportRow[] = [];
  const createdDates: (string | null)[] = [];

  rawRows.slice(0, CSV_MAX_ROWS).forEach((raw, index) => {
    const rowNumber = index + 2; // header is row 1
    const get = (field: string) => collapse(map[field] ? raw[map[field]] : "", 500);
    const warningsBefore = report.warnings.length;

    const name = sanitizePastedText(get("name")).replace(/^(name|student)\s*[:\-]\s*/i, "").slice(0, 200);
    const email = normalizeEmail(get("email"));
    const phone = normalizePhone(get("phone"));
    const countryInterested = canonicalCountry(get("countryInterested"));
    const courseInterested = collapse(get("courseInterested"), 200);
    const intake = normalizeIntake(get("intake"));
    const budget = collapse(get("budget"), 200);
    const headerScore = testHeader ? collapse(raw[testHeader], 20) : "";
    const headerTest = headerScore ? canonicalEnglishTest(testHeader!) : "";
    const englishTest = canonicalEnglishTest(get("englishTest")) || headerTest;
    const englishScore = normalizeEnglishScore(englishTest, get("englishScore") || headerScore);
    const educationLevel = collapse(get("educationLevel"), 200);
    const gpaRaw = get("gpa");
    const gpa = /^\d+(?:\.\d+)?%?$/.test(gpaRaw) ? gpaRaw : "";
    const notes = sanitizePastedText(get("notes"));
    const { status, warning: statusWarning } = parseStatus(get("status"));
    const { source, warning: sourceWarning } = parseSource(get("source"));
    const createdDate = parseDate(get("createdAt"));

    if (get("email") && !email) report.warnings.push({ row: rowNumber, field: "email", message: "invalid email address - cleared" });
    if (get("phone") && !phone) report.warnings.push({ row: rowNumber, field: "phone", message: "invalid phone number - cleared" });
    if (gpaRaw && !gpa) report.warnings.push({ row: rowNumber, field: "gpa", message: "GPA/percentage not numeric - cleared" });
    if (statusWarning) report.warnings.push({ row: rowNumber, field: "status", message: statusWarning });
    if (sourceWarning) report.warnings.push({ row: rowNumber, field: "source", message: sourceWarning });

    if (!name && !email && !phone) {
      report.skipped++;
      report.errors.push({ row: rowNumber, reason: "no name, email or phone - nothing to import" });
      return;
    }

    const dedupeKeyEmail = email ? email.toLowerCase() : "";
    const dedupeKeyPhone = phone ? phone.replace(/\D/g, "") : "";
    if ((dedupeKeyEmail && emails.has(dedupeKeyEmail)) || (dedupeKeyPhone && phones.has(dedupeKeyPhone))) {
      report.duplicates++;
      report.skipped++;
      report.warnings.push({ row: rowNumber, field: "row", message: "duplicate of an existing lead - skipped" });
      return;
    }
    if (dedupeKeyEmail) emails.add(dedupeKeyEmail);
    if (dedupeKeyPhone) phones.add(dedupeKeyPhone);

    const rawText = [
      name && `Name: ${name}`,
      email && `Email: ${email}`,
      phone && `Phone: ${phone}`,
      countryInterested && `Country: ${countryInterested}`,
      courseInterested && `Course: ${courseInterested}`,
      intake && `Intake: ${intake}`,
      englishTest && `English test: ${englishTest} ${englishScore}`.trim(),
      notes && `Notes: ${notes}`,
    ]
      .filter(Boolean)
      .join("\n");

    const score = computeScore({ name, email, phone, countryInterested, courseInterested, intake, budget, englishTest, englishScore, educationLevel, gpa, rawText });
    const priority = priorityFromScore(score);
    const followUp = followUpDate(now, followUpDays(priority));

    rows.push({
      name,
      email,
      phone,
      countryInterested,
      courseInterested,
      intake,
      budget,
      englishTest,
      englishScore,
      educationLevel,
      gpa,
      notes,
      rawText,
      status,
      source,
      score,
      priority,
      followUpDate: followUp,
    });
    createdDates.push(createdDate ? createdDate.toISOString() : null);
    report.imported++;

    for (const field of ["name", "email", "phone", "countryInterested", "courseInterested", "intake", "budget", "englishTest", "educationLevel", "gpa"] as const) {
      if (rows[rows.length - 1][field]) report.fieldFill[field] = (report.fieldFill[field] ?? 0) + 1;
    }

    if (report.warnings.length - warningsBefore > 3) {
      report.warnings.push({ row: rowNumber, field: "row", message: "multiple cleaning fixes applied" });
    }
    if (createdDate && createdDate.toISOString().slice(0, 10) > today) {
      report.warnings.push({ row: rowNumber, field: "createdAt", message: "future date kept as supplied" });
    }
  });

  return { rows, report, createdDates };
}

export const EXPORT_HEADERS = [
  "name",
  "email",
  "phone",
  "country",
  "course",
  "intake",
  "budget",
  "englishTest",
  "englishScore",
  "education",
  "gpa",
  "score",
  "priority",
  "status",
  "followUpDate",
  "source",
  "createdAt",
  "isDemo",
] as const;

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  // Guard against spreadsheet formula injection in exported cells.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** CSV with a UTF-8 BOM so Excel reads non-ASCII names correctly. */
export function buildCsv(leads: Lead[]): string {
  const lines = [EXPORT_HEADERS.join(",")];
  for (const lead of leads) {
    lines.push(
      [
        lead.name,
        lead.email,
        lead.phone,
        lead.countryInterested,
        lead.courseInterested,
        lead.intake,
        lead.budget,
        lead.englishTest,
        lead.englishScore,
        lead.educationLevel,
        lead.gpa,
        lead.score,
        lead.priority,
        lead.status,
        lead.followUpDate,
        lead.source,
        lead.createdAt,
        lead.isDemo ? "yes" : "no",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return "\uFEFF" + lines.join("\r\n");
}
