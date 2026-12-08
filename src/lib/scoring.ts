import type { LeadPriority } from "./types";

export function computeScore(fields: {
  name?: string; email?: string; phone?: string; countryInterested?: string;
  courseInterested?: string; intake?: string; budget?: string; englishTest?: string;
  educationLevel?: string; rawText?: string;
}): number {
  let score = 30;
  if (fields.name) score += 10;
  if (fields.email) score += 10;
  if (fields.phone) score += 8;
  if (fields.countryInterested) score += 12;
  if (fields.courseInterested) score += 10;
  if (fields.intake) score += 8;
  if (fields.budget) score += 6;
  if (fields.englishTest) score += 8;
  if (fields.educationLevel) score += 8;
  const t = fields.rawText ?? "";
  if (/urgent|asap|soon|immediately|this month|next month/i.test(t)) score += 6;
  if (/scholarship|loan|funding/i.test(t)) score += 4;
  return Math.min(100, score);
}

export function priorityFromScore(score: number): LeadPriority {
  return score >= 75 ? "hot" : score >= 45 ? "warm" : "cold";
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