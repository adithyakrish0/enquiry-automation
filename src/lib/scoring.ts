import type { LeadPriority } from "./types";

export interface ScoreInput {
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
  rawText?: string;
}

export interface ScorePart {
  label: string;
  points: number;
}

/**
 * Rubric (max 100):
 *  - contact details .... 23 (name 7, email 10, phone 6)
 *  - study intent ....... 26 (country 10, course 9, intake 7)
 *  - readiness .......... 25 (budget 7, test 4, score 4, education 6, gpa 4)
 *  - buying signals ..... 26 (urgency 10, funding 6, intake within 9 months 5,
 *                            competitive test score 3, strong GPA 2)
 *
 * A fully specified enquiry without buying signals scores 74 (Warm). Hot needs
 * completeness plus a real signal (urgency, funding, near intake, strong test).
 * The AI never supplies this number.
 */
const COMPETITIVE: Record<string, [number, number]> = {
  IELTS: [7, 9],
  TOEFL: [100, 120],
  PTE: [65, 90],
  Duolingo: [120, 160],
  GRE: [310, 340],
  GMAT: [650, 800],
  SAT: [1300, 1600],
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function monthsUntil(intake: string, now: Date): number | null {
  const match = intake.match(/([A-Za-z]{3,9})\s+(\d{4})/);
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
  if (month === -1) return null;
  const year = Number(match[2]);
  return (year - now.getUTCFullYear()) * 12 + (month - now.getUTCMonth());
}

function isCompetitiveScore(test: string, score: string): boolean {
  const range = COMPETITIVE[test];
  if (!range) return false;
  const value = Number(score.match(/\d+(?:\.\d+)?/)?.[0] ?? "");
  if (!Number.isFinite(value)) return false;
  return value >= range[0] && value <= range[1];
}

function isStrongGpa(gpa: string): boolean {
  const value = Number(gpa.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(value) || !gpa) return false;
  if (gpa.includes("%")) return value >= 75;
  return value >= 7.5;
}

export function scoreBreakdown(fields: ScoreInput, now: Date = new Date()): ScorePart[] {
  const parts: ScorePart[] = [];

  if (fields.name?.trim()) parts.push({ label: "Name provided", points: 7 });
  if (fields.email?.trim()) parts.push({ label: "Email provided", points: 10 });
  if (fields.phone?.trim()) parts.push({ label: "Phone provided", points: 6 });
  if (fields.countryInterested?.trim()) parts.push({ label: "Destination country", points: 10 });
  if (fields.courseInterested?.trim()) parts.push({ label: "Course specified", points: 9 });
  if (fields.intake?.trim()) parts.push({ label: "Intake specified", points: 7 });
  if (fields.budget?.trim()) parts.push({ label: "Budget shared", points: 7 });
  if (fields.englishTest?.trim()) parts.push({ label: "English test known", points: 4 });
  if (fields.englishScore?.trim()) parts.push({ label: "Test score known", points: 4 });
  if (fields.educationLevel?.trim()) parts.push({ label: "Education background", points: 6 });
  if (fields.gpa?.trim()) parts.push({ label: "GPA shared", points: 4 });

  const text = fields.rawText ?? "";
  if (/urgent|asap|soon|immediately|this month|next month/i.test(text)) parts.push({ label: "Urgent timeline", points: 10 });
  if (/scholarship|loan|funding|finance/i.test(text)) parts.push({ label: "Funding discussion", points: 6 });

  const months = monthsUntil(fields.intake ?? "", now);
  if (months !== null && months >= 0 && months <= 9) parts.push({ label: "Intake within 9 months", points: 5 });
  if (fields.englishTest && fields.englishScore && isCompetitiveScore(fields.englishTest, fields.englishScore)) {
    parts.push({ label: "Competitive test score", points: 3 });
  }
  if (fields.gpa && isStrongGpa(fields.gpa)) parts.push({ label: "Strong GPA", points: 2 });

  return parts;
}

export function computeScore(fields: ScoreInput, now: Date = new Date()): number {
  const total = scoreBreakdown(fields, now).reduce((sum, part) => sum + part.points, 0);
  return Math.max(0, Math.min(100, total));
}

export function priorityFromScore(score: number): LeadPriority {
  return score >= 80 ? "hot" : score >= 50 ? "warm" : "cold";
}

export function followUpDays(priority: LeadPriority): number {
  return priority === "hot" ? 2 : priority === "warm" ? 5 : 10;
}

export function isOverdue(followUpDate: string, status: string, today: string): boolean {
  if (!followUpDate) return false;
  if (status === "enrolled" || status === "lost") return false;
  return followUpDate < today;
}

export function followUpDate(from: Date, days: number): string {
  return new Date(from.getTime() + days * 86400000).toISOString().slice(0, 10);
}

export function scoringFor(fields: ScoreInput, now: Date = new Date()) {
  const score = computeScore(fields, now);
  const priority = priorityFromScore(score);
  const days = followUpDays(priority);
  return { score, priority, followUpDays: days, followUpDate: followUpDate(now, days), breakdown: scoreBreakdown(fields, now) };
}
