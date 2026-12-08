export type LeadSource = "web_form" | "whatsapp" | "email" | "phone" | "walk_in";
export type LeadStatus = "new" | "contacted" | "qualified" | "applied" | "enrolled" | "lost";
export type LeadPriority = "hot" | "warm" | "cold";

export interface Activity {
  id: string;
  leadId: string;
  type: "created" | "status_change" | "note" | "reply_sent" | "follow_up" | "ai_processed";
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
  isDemo?: boolean;
  sessionId?: string;
  createdAt: string;
  updatedAt: string;
}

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
  score: number;
  priority: LeadPriority;
  draftedReply: string;
  followUpDays: number;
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

export const PRIORITY_COLORS: Record<LeadPriority, string> = {
  hot: "bg-red-100 text-red-700",
  warm: "bg-amber-100 text-amber-700",
  cold: "bg-sky-100 text-sky-700",
};

export const SOURCE_LABELS: Record<LeadSource, string> = {
  web_form: "Web form",
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone",
  walk_in: "Walk-in",
};