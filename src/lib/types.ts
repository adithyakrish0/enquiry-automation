export type LeadSource = "web_form" | "whatsapp" | "email" | "phone" | "walk_in";
export type LeadStatus = "new" | "contacted" | "qualified" | "applied" | "enrolled" | "lost";
export type LeadPriority = "hot" | "warm" | "cold";

export interface Activity {
  id: string;
  leadId: string;
  type: "created" | "status_change" | "note" | "reply_sent" | "follow_up" | "ai_processed" | "imported";
  text: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  source: LeadSource;
  rawText: string;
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
  score: number;
  priority: LeadPriority;
  status: LeadStatus;
  draftedReply: string;
  followUpDate: string;
  isDemo: boolean;
  sessionId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * What the AI is allowed to return: extracted facts and a drafted reply only.
 * `score`, `priority` and `followUpDays` are always computed in code (lib/scoring.ts).
 */
export interface ExtractedLead {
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
  draftedReply: string;
}

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  applied: "Applied",
  enrolled: "Enrolled",
  lost: "Lost",
};

export const STATUS_ORDER: LeadStatus[] = ["new", "contacted", "qualified", "applied", "enrolled", "lost"];

export const STATUS_BADGE: Record<LeadStatus, string> = {
  new: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200",
  contacted: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200",
  qualified: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200",
  applied: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  enrolled: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200",
  lost: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200",
};

export const PRIORITY_COLORS: Record<LeadPriority, string> = {
  hot: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  warm: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  cold: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200",
};

export const SOURCE_LABELS: Record<LeadSource, string> = {
  web_form: "Web form",
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone",
  walk_in: "Walk-in",
};

export const SOURCE_ORDER: LeadSource[] = ["web_form", "whatsapp", "email", "phone", "walk_in"];
