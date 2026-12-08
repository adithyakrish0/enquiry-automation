import { z } from "zod";

export const LeadSourceEnum = z.enum(["web_form", "whatsapp", "email", "phone", "walk_in"]);
export const LeadStatusEnum = z.enum(["new", "contacted", "qualified", "applied", "enrolled", "lost"]);
export const LeadPriorityEnum = z.enum(["hot", "warm", "cold"]);

export const ProcessEnquirySchema = z.object({
  rawText: z.string().min(1).max(10000),
  source: LeadSourceEnum.default("web_form"),
});

export const LeadPatchSchema = z.object({
  name: z.string().max(200).optional(),
  email: z.string().max(200).optional(),
  phone: z.string().max(50).optional(),
  countryInterested: z.string().max(100).optional(),
  courseInterested: z.string().max(200).optional(),
  intake: z.string().max(100).optional(),
  budget: z.string().max(200).optional(),
  englishTest: z.string().max(50).optional(),
  englishScore: z.string().max(20).optional(),
  educationLevel: z.string().max(200).optional(),
  gpa: z.string().max(20).optional(),
  notes: z.string().max(2000).optional(),
  score: z.number().int().min(0).max(100).optional(),
  priority: LeadPriorityEnum.optional(),
  status: LeadStatusEnum.optional(),
  draftedReply: z.string().max(10000).optional(),
  followUpDate: z.string().max(20).optional(),
  note: z.string().max(2000).optional(),
  replySent: z.boolean().optional(),
});

export const CsvRowSchema = z.object({
  name: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  country: z.string().optional(),
  course: z.string().optional(),
  intake: z.string().optional(),
  budget: z.string().optional(),
  englishTest: z.string().optional(),
  englishScore: z.string().optional(),
  education: z.string().optional(),
  gpa: z.string().optional(),
  status: z.string().optional(),
});

// Prompt-injection defense: strip common injection markers
export function sanitizePastedText(input: string): string {
  return input
    .replace(/ignore (all|previous|above) instructions/gi, "[filtered]")
    .replace(/system\s*:/gi, "[filtered]:")
    .replace(/<\/?script[^>]*>/gi, "")
    .slice(0, 10000);
}