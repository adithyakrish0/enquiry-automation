import { getSupabase, hasSupabase } from "./supabase";
import type { Lead, Activity, LeadStatus, LeadSource, LeadPriority } from "./types";

const USE_MEMORY = !hasSupabase() || (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes("your-project");

// ---------- In-memory fallback store ----------
type MemLead = Lead & { raw_text?: string };
const memLeads = new Map<string, any>();
const memActivities = new Map<string, Activity[]>();
const memSessions = new Set<string>();

function memRowToLead(r: any): Lead {
  return {
    id: r.id, source: r.source, rawText: r.raw_text, name: r.name, email: r.email, phone: r.phone,
    countryInterested: r.country_interested, courseInterested: r.course_interested, intake: r.intake,
    budget: r.budget, englishTest: r.english_test, englishScore: r.english_score, educationLevel: r.education_level,
    gpa: r.gpa, notes: r.notes, score: r.score, priority: r.priority, status: r.status,
    draftedReply: r.drafted_reply, followUpDate: r.follow_up_date ?? "", isDemo: r.is_demo,
    sessionId: r.session_id, createdAt: r.created_at, updatedAt: r.updated_at,
  } as Lead;
}

function memNow() { return new Date().toISOString(); }

async function memEnsureSession(sessionId: string) { memSessions.add(sessionId); }
async function memCleanup() {}

async function memListLeads(sessionId: string): Promise<Lead[]> {
  const out: any[] = [];
  for (const r of memLeads.values()) {
    if (r.session_id === sessionId || r.is_demo) out.push(r);
  }
  out.sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  return out.map(memRowToLead);
}
async function memGetLead(id: string, sessionId: string): Promise<Lead | null> {
  const r = memLeads.get(id);
  if (!r) return null;
  if (!r.is_demo && r.session_id !== sessionId) return null;
  return memRowToLead(r);
}
async function memCreateLead(data: any): Promise<Lead> {
  const id = (global as any).crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  const now = data.createdAt ?? memNow();
  const r: any = {
    id, session_id: data.sessionId, source: data.source, raw_text: data.rawText,
    name: data.name ?? "", email: data.email ?? "", phone: data.phone ?? "",
    country_interested: data.countryInterested ?? "", course_interested: data.courseInterested ?? "",
    intake: data.intake ?? "", budget: data.budget ?? "", english_test: data.englishTest ?? "",
    english_score: data.englishScore ?? "", education_level: data.educationLevel ?? "", gpa: data.gpa ?? "",
    notes: data.notes ?? "", score: data.score ?? 0, priority: data.priority ?? "warm",
    status: data.status ?? "new", drafted_reply: data.draftedReply ?? "",
    follow_up_date: data.followUpDate || null, is_demo: data.isDemo ?? false,
    created_at: now, updated_at: now,
  };
  memLeads.set(id, r);
  const act: Activity = { id: Math.random().toString(36).slice(2), leadId: id, type: "created", text: `Enquiry captured from ${String(data.source).replace("_", " ")}.`, createdAt: now };
  memActivities.set(id, [act]);
  return memRowToLead(r);
}
async function memUpdateLead(id: string, sessionId: string, patch: any): Promise<Lead | null> {
  const r = memLeads.get(id);
  if (!r) return null;
  if (r.is_demo) return null;
  if (!r.is_demo && r.session_id !== sessionId) return null;
  const map: Record<string, string> = {
    name: "name", email: "email", phone: "phone", countryInterested: "country_interested",
    courseInterested: "course_interested", intake: "intake", budget: "budget",
    englishTest: "english_test", englishScore: "english_score", educationLevel: "education_level",
    gpa: "gpa", notes: "notes", score: "score", priority: "priority", status: "status",
    draftedReply: "drafted_reply", followUpDate: "follow_up_date", rawText: "raw_text", source: "source",
  };
  for (const k of Object.keys(patch)) {
    if (map[k]) r[map[k]] = (k === "followUpDate" && patch[k] === "") ? null : patch[k];
  }
  r.updated_at = memNow();
  if (patch.status) {
    const acts = memActivities.get(id) ?? [];
    acts.unshift({ id: Math.random().toString(36).slice(2), leadId: id, type: "status_change", text: `Status changed to ${patch.status}.`, createdAt: memNow() });
    memActivities.set(id, acts);
  }
  if (patch.note) {
    const acts = memActivities.get(id) ?? [];
    acts.unshift({ id: Math.random().toString(36).slice(2), leadId: id, type: "note", text: String(patch.note), createdAt: memNow() });
    memActivities.set(id, acts);
  }
  if (patch.replySent) {
    const acts = memActivities.get(id) ?? [];
    acts.unshift({ id: Math.random().toString(36).slice(2), leadId: id, type: "reply_sent", text: "Reply sent to student.", createdAt: memNow() });
    memActivities.set(id, acts);
  }
  return memRowToLead(r);
}
async function memDeleteLead(id: string, sessionId: string): Promise<boolean> {
  const r = memLeads.get(id);
  if (!r || r.is_demo || r.session_id !== sessionId) return false;
  memLeads.delete(id);
  memActivities.delete(id);
  return true;
}
async function memAddActivity(leadId: string, sessionId: string, type: Activity["type"], text: string): Promise<Activity> {
  const a: Activity = { id: Math.random().toString(36).slice(2), leadId, type, text, createdAt: memNow() };
  const acts = memActivities.get(leadId) ?? [];
  acts.unshift(a);
  memActivities.set(leadId, acts);
  return a;
}
async function memListActivities(leadId: string): Promise<Activity[]> {
  return memActivities.get(leadId) ?? [];
}
async function memHasAny(sessionId: string): Promise<boolean> {
  for (const r of memLeads.values()) if (r.session_id === sessionId) return true;
  return false;
}

// ---------- Supabase path ----------

function rowToLead(row: any): Lead {
  return {
    id: row.id, source: row.source, rawText: row.raw_text, name: row.name, email: row.email, phone: row.phone,
    countryInterested: row.country_interested, courseInterested: row.course_interested, intake: row.intake,
    budget: row.budget, englishTest: row.english_test, englishScore: row.english_score, educationLevel: row.education_level,
    gpa: row.gpa, notes: row.notes, score: row.score, priority: row.priority, status: row.status,
    draftedReply: row.drafted_reply, followUpDate: row.follow_up_date ?? "", isDemo: row.is_demo,
    sessionId: row.session_id, createdAt: row.created_at, updatedAt: row.updated_at,
  } as Lead;
}

// ---------- Public API (dispatches) ----------
export async function ensureSession(sessionId: string) {
  if (USE_MEMORY) { memEnsureSession(sessionId); return; }
  const sb = getSupabase();
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await sb.from("sessions").upsert({ id: sessionId, last_seen: new Date().toISOString(), expires_at: expires }, { onConflict: "id" });
}

export async function cleanupExpired() {
  if (USE_MEMORY) { await memCleanup(); return; }
  const sb = getSupabase();
  const now = new Date().toISOString();
  await sb.from("sessions").delete().lt("expires_at", now);
}

export async function listLeads(sessionId: string): Promise<Lead[]> {
  if (USE_MEMORY) return memListLeads(sessionId);
  const sb = getSupabase();
  const { data, error } = await sb.from("leads").select("*").or(`session_id.eq.${sessionId},is_demo.eq.true`).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(rowToLead);
}

export async function getLead(id: string, sessionId: string): Promise<Lead | null> {
  if (USE_MEMORY) return memGetLead(id, sessionId);
  const sb = getSupabase();
  const { data, error } = await sb.from("leads").select("*").eq("id", id).single();
  if (error || !data) return null;
  if (!data.is_demo && data.session_id !== sessionId) return null;
  return rowToLead(data);
}

export async function createLead(data: any): Promise<Lead> {
  if (USE_MEMORY) return memCreateLead(data);
  const sb = getSupabase();
  const payload = {
    session_id: data.sessionId, source: data.source, raw_text: data.rawText,
    name: data.name ?? "", email: data.email ?? "", phone: data.phone ?? "",
    country_interested: data.countryInterested ?? "", course_interested: data.courseInterested ?? "",
    intake: data.intake ?? "", budget: data.budget ?? "", english_test: data.englishTest ?? "",
    english_score: data.englishScore ?? "", education_level: data.educationLevel ?? "", gpa: data.gpa ?? "",
    notes: data.notes ?? "", score: data.score ?? 0, priority: data.priority ?? "warm",
    status: data.status ?? "new", drafted_reply: data.draftedReply ?? "",
    follow_up_date: data.followUpDate || null, is_demo: data.isDemo ?? false,
    ...(data.createdAt ? { created_at: data.createdAt } : {}),
  };
  const { data: row, error } = await sb.from("leads").insert(payload).select().single();
  if (error) throw error;
  await addActivity(row.id, data.sessionId, "created", `Enquiry captured from ${String(data.source).replace("_", " ")}.`);
  return rowToLead(row);
}

export async function updateLead(id: string, sessionId: string, patch: any): Promise<Lead | null> {
  if (USE_MEMORY) return memUpdateLead(id, sessionId, patch);
  const sb = getSupabase();
  const existing = await getLead(id, sessionId);
  if (!existing || existing.isDemo) return null;
  const map: Record<string, string> = {
    name: "name", email: "email", phone: "phone", countryInterested: "country_interested",
    courseInterested: "course_interested", intake: "intake", budget: "budget",
    englishTest: "english_test", englishScore: "english_score", educationLevel: "education_level",
    gpa: "gpa", notes: "notes", score: "score", priority: "priority", status: "status",
    draftedReply: "drafted_reply", followUpDate: "follow_up_date", rawText: "raw_text", source: "source",
  };
  const update: any = {};
  for (const k of Object.keys(patch)) { if (map[k]) update[map[k]] = (k === "followUpDate" && patch[k] === "") ? null : patch[k]; }
  const { data: row, error } = await sb.from("leads").update(update).eq("id", id).select().single();
  if (error) throw error;
  if (patch.status && patch.status !== existing.status) await addActivity(id, sessionId, "status_change", `Status changed from ${existing.status} to ${patch.status}.`);
  if (patch.note) await addActivity(id, sessionId, "note", String(patch.note));
  if (patch.replySent) await addActivity(id, sessionId, "reply_sent", "Reply sent to student.");
  return rowToLead(row);
}

export async function deleteLead(id: string, sessionId: string): Promise<boolean> {
  if (USE_MEMORY) return memDeleteLead(id, sessionId);
  const sb = getSupabase();
  const existing = await getLead(id, sessionId);
  if (!existing || existing.isDemo) return false;
  const { error } = await sb.from("leads").delete().eq("id", id).eq("session_id", sessionId);
  if (error) throw error;
  return true;
}

export async function addActivity(leadId: string, sessionId: string, type: Activity["type"], text: string): Promise<Activity> {
  if (USE_MEMORY) return memAddActivity(leadId, sessionId, type, text);
  const sb = getSupabase();
  const { data, error } = await sb.from("activities").insert({ lead_id: leadId, session_id: sessionId, type, text }).select().single();
  if (error) throw error;
  return { id: data.id, leadId: data.lead_id, type: data.type, text: data.text, createdAt: data.created_at } as Activity;
}

export async function listActivities(leadId: string): Promise<Activity[]> {
  if (USE_MEMORY) return memListActivities(leadId);
  const sb = getSupabase();
  const { data, error } = await sb.from("activities").select("*").eq("lead_id", leadId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ id: r.id, leadId: r.lead_id, type: r.type, text: r.text, createdAt: r.created_at }));
}

export function hasAnyLeads(_sessionId: string): boolean { return false; }

// seedDemo needs memory-aware seeding; handle in seedDemo module
export { } from "./supabase";