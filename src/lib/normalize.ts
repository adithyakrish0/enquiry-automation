import type { LeadSource } from "./types";
import { sanitizePastedText } from "./validation";

/** Canonical destination countries used across extraction, demo data and charts. */
export const COUNTRY_ALIASES: Record<string, string> = {
  uk: "UK",
  "u.k.": "UK",
  "united kingdom": "UK",
  britain: "UK",
  "great britain": "UK",
  england: "UK",
  usa: "USA",
  "u.s.a.": "USA",
  "u.s.": "USA",
  us: "USA",
  "united states": "USA",
  "united states of america": "USA",
  america: "USA",
  canada: "Canada",
  australia: "Australia",
  germany: "Germany",
  ireland: "Ireland",
  "new zealand": "New Zealand",
  nz: "New Zealand",
  singapore: "Singapore",
  france: "France",
  italy: "Italy",
  spain: "Spain",
  netherlands: "Netherlands",
  holland: "Netherlands",
  sweden: "Sweden",
  denmark: "Denmark",
  finland: "Finland",
  japan: "Japan",
  "south korea": "South Korea",
  korea: "South Korea",
  uae: "UAE",
  dubai: "UAE",
  switzerland: "Switzerland",
  norway: "Norway",
};

export const KNOWN_COUNTRIES = [
  "Canada",
  "UK",
  "Australia",
  "USA",
  "Germany",
  "Ireland",
  "New Zealand",
  "Singapore",
  "France",
  "Italy",
  "Spain",
  "Netherlands",
  "Sweden",
  "Denmark",
  "Finland",
  "Japan",
  "South Korea",
  "UAE",
  "Switzerland",
  "Norway",
];

export const ENGLISH_TESTS = ["IELTS", "TOEFL", "PTE", "Duolingo", "GRE", "GMAT", "SAT"] as const;

export function collapse(value: unknown, max = 500): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function normalizeEmail(raw: string): string {
  const value = collapse(raw, 200).toLowerCase();
  if (!value) return "";
  const repaired = value
    .replace(/\s*\(at\)\s*|\s+at\s+|\s*\[at\]\s*/gi, "@")
    .replace(/\s*\(dot\)\s*|\s+dot\s+|\s*\[dot\]\s*/gi, ".")
    .replace(/\s+/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(repaired)) return "";
  return repaired;
}

export function normalizePhone(raw: string): string {
  const value = collapse(raw, 50);
  if (!value) return "";
  const digits = value.replace(/[^\d]/g, "");
  if (digits.length < 7) return "";
  return value.replace(/[^\d+()\-\s.]/g, "").trim();
}

export function canonicalCountry(raw: string): string {
  const value = collapse(raw, 100);
  if (!value) return "";
  const key = value.toLowerCase().replace(/[.]/g, (m) => m).trim();
  if (COUNTRY_ALIASES[key]) return COUNTRY_ALIASES[key];
  const withoutPunct = key.replace(/[.,]/g, "").trim();
  if (COUNTRY_ALIASES[withoutPunct]) return COUNTRY_ALIASES[withoutPunct];
  const match = KNOWN_COUNTRIES.find((c) => c.toLowerCase() === key || key.includes(c.toLowerCase()));
  if (match) return match;
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function canonicalEnglishTest(raw: string): string {
  const value = collapse(raw, 50);
  if (!value) return "";
  const upper = value.toUpperCase();
  const found = ENGLISH_TESTS.find((t) => upper.includes(t.toUpperCase()));
  if (found) return found;
  if (/not\s*taken|none|no test|n\/a/i.test(value)) return "";
  return value;
}

export function normalizeEnglishScore(test: string, raw: string): string {
  const value = collapse(raw, 20);
  if (!value) return "";
  const number = value.match(/\d+(?:\.\d+)?/);
  if (!number) return "";
  if (!test) return number[0];
  const score = Number(number[0]);
  const ranges: Record<string, [number, number]> = {
    IELTS: [0, 9],
    PTE: [10, 90],
    TOEFL: [0, 120],
    Duolingo: [10, 160],
    GRE: [260, 340],
    GMAT: [200, 800],
    SAT: [400, 1600],
  };
  const range = ranges[test];
  if (range && (score < range[0] || score > range[1])) return "";
  return number[0];
}

export function normalizeIntake(raw: string): string {
  const value = collapse(raw, 100);
  if (!value) return "";
  const monthYear = value.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t)?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|fall|spring|summer|winter)\s*'?(\d{4})\b/i,
  );
  if (monthYear) {
    const month = monthYear[1];
    const label = /fall|spring|summer|winter/i.test(month)
      ? month.charAt(0).toUpperCase() + month.slice(1).toLowerCase()
      : month.charAt(0).toUpperCase() + month.slice(1, 3).toLowerCase();
    return `${label} ${monthYear[2]}`;
  }
  const year = value.match(/\b20\d{2}\b/);
  if (year) return year[0];
  return value.slice(0, 40);
}

export interface RawExtraction {
  name?: string;
  email?: string;
  phone?: string;
  countryInterested?: string;
  courseInterested?: string;
  intake?: string;
  budget?: string;
  englishTest?: string;
  englishScore?: string;
  educationLevel?: string;
  gpa?: string;
  notes?: string;
  draftedReply?: string;
}

/**
 * Deterministic post-processing of the model output: trim, repair, validate and
 * canonicalise. The model never supplies score/priority/follow-up values.
 */
export function normalizeExtraction(input: RawExtraction): Required<Omit<RawExtraction, "draftedReply">> & {
  draftedReply: string;
} {
  const englishTest = canonicalEnglishTest(input.englishTest ?? "");
  return {
    name: collapse(input.name, 200).replace(/\s+/g, " "),
    email: normalizeEmail(input.email ?? ""),
    phone: normalizePhone(input.phone ?? ""),
    countryInterested: canonicalCountry(input.countryInterested ?? ""),
    courseInterested: collapse(input.courseInterested, 200),
    intake: normalizeIntake(input.intake ?? ""),
    budget: collapse(input.budget, 200),
    englishTest,
    englishScore: normalizeEnglishScore(englishTest, input.englishScore ?? ""),
    educationLevel: collapse(input.educationLevel, 200),
    gpa: collapse(input.gpa, 20).replace(/^gpa[:\s]*/i, ""),
    notes: sanitizePastedText(collapse(input.notes, 1000)),
    draftedReply: (input.draftedReply ?? "").trim().slice(0, 8000),
  };
}

/** Builds a grounded reply template from extracted facts (used only if the model returns no draft). */
export function buildReplyTemplate(fields: { name?: string; countryInterested?: string; courseInterested?: string }, signature = "Student Counselling Team"): string {
  const firstName = (fields.name || "").trim().split(/\s+/)[0] || "there";
  const programme = [fields.courseInterested, fields.countryInterested].filter(Boolean).join(" in ");
  return [
    `Dear ${firstName},`,
    "",
    `Thank you for reaching out to Northstar Overseas Education${programme ? ` about ${programme}` : ""}. Our counsellors would be glad to help you plan the next steps.`,
    "",
    "To give you accurate advice, could you share your academic transcripts, English test scores (if available), budget range and preferred intake? We can then shortlist universities, outline scholarship options and walk you through the visa process.",
    "",
    "Would a free 30-minute counselling call this week work for you? Just reply with two time slots that suit you.",
    "",
    "Warm regards,",
    signature,
    "Northstar Overseas Education",
  ].join("\n");
}

export function sourceLabel(source: LeadSource): string {
  return source.replace(/_/g, " ");
}
