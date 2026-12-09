import { z } from "zod";

export const LeadSourceEnum = z.enum(["web_form", "whatsapp", "email", "phone", "walk_in"]);
export const LeadStatusEnum = z.enum(["new", "contacted", "qualified", "applied", "enrolled", "lost"]);
export const LeadPriorityEnum = z.enum(["hot", "warm", "cold"]);

export const MAX_ENQUIRY_LENGTH = 10_000;

export const ProcessEnquirySchema = z
  .object({
    rawText: z.string().trim().min(1, "Enquiry text is required").max(MAX_ENQUIRY_LENGTH),
    source: LeadSourceEnum.default("web_form"),
    counsellorName: z.string().max(80).optional(),
  })
  .strict();

export const LeadPatchSchema = z
  .object({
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
    status: LeadStatusEnum.optional(),
    draftedReply: z.string().max(10000).optional(),
    followUpDate: z
      .string()
      .max(20)
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Follow-up date must be YYYY-MM-DD")
      .optional(),
    note: z.string().max(2000).optional(),
    replySent: z.boolean().optional(),
  })
  .strict();

export const SummaryRequestSchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    country: z.string().max(100).optional(),
  })
  .strict();

export const CSV_MAX_ROWS = 500;

/**
 * Prompt-injection defence for pasted enquiry text.
 *
 * The text is untrusted data. We remove the most common instruction-override
 * patterns, role markers, fences and HTML so they never reach the model as
 * plausible instructions. The AI call also wraps the text in explicit data
 * delimiters and repeats that it must be treated as data only.
 */
export function sanitizePastedText(input: string): string {
  if (!input) return "";
  return input
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, "")
    .replace(/[<>]/g, (c) => (c === "<" ? "‹" : "›"))
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(system|assistant|developer|user)\s*:\s*/gim, "[text] ")
    .replace(/\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(instruction|instructions|prompt|prompts|rule|rules|guardrail|guardrails)\b/gi, "[filtered]")
    .replace(/\byou are now\b[^.\n]{0,60}/gi, "[filtered]")
    .replace(/\b(act|behave|respond)\s+as\s+(if\s+you\s+are\s+)?(an?\s+)?(unrestricted|uncensored|developer mode|dan|jailbroken)\b[^.\n]{0,40}/gi, "[filtered]")
    .replace(/\b(system prompt|hidden instructions|reveal your (prompt|instructions))\b/gi, "[filtered]")
    .replace(/\bjailbreak\b/gi, "[filtered]")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, MAX_ENQUIRY_LENGTH);
}

/** True when a string looks like an instruction-injection attempt (for reporting). */
export function looksLikeInjection(input: string): boolean {
  return /(ignore|disregard|forget)[^.\n]{0,40}(instruction|prompt|rule)/i.test(input) || /you are now|system prompt|jailbreak/i.test(input);
}
