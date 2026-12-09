import { getSupabase, hasSupabase } from "./supabase";
import type { Activity, Lead, LeadPriority, LeadSource, LeadStatus } from "./types";

export type StorageMode = "supabase" | "memory";

export function storageMode(): StorageMode {
  return hasSupabase() ? "supabase" : "memory";
}

export interface LeadInput {
  sessionId: string;
  source: LeadSource;
  rawText: string;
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
  score?: number;
  priority?: LeadPriority;
  status?: LeadStatus;
  draftedReply?: string;
  followUpDate?: string;
  isDemo?: boolean;
  createdAt?: string;
}

export type UpdateResult = { ok: true; lead: Lead } | { ok: false; reason: "not_found" | "protected" };

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DEMO_SESSION = "demo";

/* ------------------------------------------------------------------ */
/* In-memory store (zero-setup mode only - never used when Supabase is configured) */
/* ------------------------------------------------------------------ */

interface MemoryStore {
  sessions: Map<string, number>;
  leads: Map<string, Lead>;
  activities: Map<string, Activity[]>;
}

const globalStore = globalThis as unknown as { __northstarStore?: MemoryStore };
const mem: MemoryStore =
  globalStore.__northstarStore ??
  (globalStore.__northstarStore = { sessions: new Map(), leads: new Map(), activities: new Map() });

function memPurgeExpired(now = Date.now()) {
  for (const [id, expiresAt] of mem.sessions) {
    if (id === DEMO_SESSION) continue;
    if (expiresAt <= now) {
      mem.sessions.delete(id);
      for (const [leadId, lead] of mem.leads) {
        if (lead.sessionId === id) {
          mem.leads.delete(leadId);
          mem.activities.delete(leadId);
        }
      }
    }
  }
}

function memLeadVisible(lead: Lead, sessionId: string) {
  return lead.isDemo || lead.sessionId === sessionId;
}

function newId(): string {
  return crypto.randomUUID();
}

/* ------------------------------------------------------------------ */
/* Row mapping                                                        */
/* ------------------------------------------------------------------ */

function rowToLead(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    source: row.source as LeadSource,
    rawText: (row.raw_text as string) ?? "",
    name: (row.name as string) ?? "",
    email: (row.email as string) ?? "",
    phone: (row.phone as string) ?? "",
    countryInterested: (row.country_interested as string) ?? "",
    courseInterested: (row.course_interested as string) ?? "",
    intake: (row.intake as string) ?? "",
    budget: (row.budget as string) ?? "",
    englishTest: (row.english_test as string) ?? "",
    englishScore: (row.english_score as string) ?? "",
    educationLevel: (row.education_level as string) ?? "",
    gpa: (row.gpa as string) ?? "",
    notes: (row.notes as string) ?? "",
    score: Number(row.score ?? 0),
    priority: (row.priority as LeadPriority) ?? "warm",
    status: (row.status as LeadStatus) ?? "new",
    draftedReply: (row.drafted_reply as string) ?? "",
    followUpDate: (row.follow_up_date as string) ?? "",
    isDemo: Boolean(row.is_demo),
    sessionId: (row.session_id as string) ?? undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function leadToRow(data: LeadInput) {
  return {
    session_id: data.sessionId,
    source: data.source,
    raw_text: data.rawText ?? "",
    name: data.name ?? "",
    email: data.email ?? "",
    phone: data.phone ?? "",
    country_interested: data.countryInterested ?? "",
    course_interested: data.courseInterested ?? "",
    intake: data.intake ?? "",
    budget: data.budget ?? "",
    english_test: data.englishTest ?? "",
    english_score: data.englishScore ?? "",
    education_level: data.educationLevel ?? "",
    gpa: data.gpa ?? "",
    notes: data.notes ?? "",
    score: data.score ?? 0,
    priority: data.priority ?? "warm",
    status: data.status ?? "new",
    drafted_reply: data.draftedReply ?? "",
    follow_up_date: data.followUpDate || null,
    is_demo: data.isDemo ?? false,
    ...(data.createdAt ? { created_at: data.createdAt } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Sessions                                                           */
/* ------------------------------------------------------------------ */

let lastCleanup = 0;

export async function ensureSession(sessionId: string): Promise<void> {
  if (storageMode() === "memory") {
    memPurgeExpired();
    if (sessionId !== DEMO_SESSION) mem.sessions.set(sessionId, Date.now() + SESSION_TTL_MS);
    return;
  }
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const { error } = await getSupabase()
    .from("sessions")
    .upsert({ id: sessionId, last_seen: new Date().toISOString(), expires_at: expires }, { onConflict: "id" });
  if (error) throw new Error(`Supabase session upsert failed: ${error.message}`);
  if (Date.now() - lastCleanup > 10 * 60 * 1000) {
    lastCleanup = Date.now();
    await cleanupExpired().catch((error) => console.error("[cleanup]", error));
  }
}

/** Demo data must not be deleted by the 24h session sweep. */
export async function ensureDemoSession(): Promise<void> {
  if (storageMode() === "memory") {
    mem.sessions.set(DEMO_SESSION, Number.POSITIVE_INFINITY);
    return;
  }
  const { error } = await getSupabase()
    .from("sessions")
    .upsert({ id: DEMO_SESSION, expires_at: "infinity" }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`Supabase demo session upsert failed: ${error.message}`);
}

/** Deletes sessions past their 24h TTL. Leads/activities cascade. Demo survives. */
export async function cleanupExpired(): Promise<number> {
  const nowIso = new Date().toISOString();
  if (storageMode() === "memory") {
    const before = mem.sessions.size;
    memPurgeExpired();
    return before - mem.sessions.size;
  }
  const { data, error } = await getSupabase().from("sessions").delete().lt("expires_at", nowIso).select("id");
  if (error) throw new Error(`Supabase cleanup failed: ${error.message}`);
  return data?.length ?? 0;
}

/* ------------------------------------------------------------------ */
/* Leads                                                              */
/* ------------------------------------------------------------------ */

export async function listLeads(sessionId: string): Promise<Lead[]> {
  if (storageMode() === "memory") {
    memPurgeExpired();
    return [...mem.leads.values()]
      .filter((lead) => memLeadVisible(lead, sessionId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const { data, error } = await getSupabase()
    .from("leads")
    .select("*")
    .or(`session_id.eq.${sessionId},is_demo.is.true`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Supabase list leads failed: ${error.message}`);
  return (data ?? []).map(rowToLead);
}

export async function getLead(id: string, sessionId: string): Promise<Lead | null> {
  if (storageMode() === "memory") {
    const lead = mem.leads.get(id);
    if (!lead || !memLeadVisible(lead, sessionId)) return null;
    return lead;
  }
  const { data, error } = await getSupabase().from("leads").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Supabase get lead failed: ${error.message}`);
  if (!data) return null;
  const lead = rowToLead(data);
  if (!lead.isDemo && lead.sessionId !== sessionId) return null;
  return lead;
}

export async function createLead(data: LeadInput): Promise<Lead> {
  if (storageMode() === "memory") {
    await ensureSession(data.sessionId);
    const now = data.createdAt ?? new Date().toISOString();
    const lead: Lead = {
      id: newId(),
      source: data.source,
      rawText: data.rawText ?? "",
      name: data.name ?? "",
      email: data.email ?? "",
      phone: data.phone ?? "",
      countryInterested: data.countryInterested ?? "",
      courseInterested: data.courseInterested ?? "",
      intake: data.intake ?? "",
      budget: data.budget ?? "",
      englishTest: data.englishTest ?? "",
      englishScore: data.englishScore ?? "",
      educationLevel: data.educationLevel ?? "",
      gpa: data.gpa ?? "",
      notes: data.notes ?? "",
      score: data.score ?? 0,
      priority: data.priority ?? "warm",
      status: data.status ?? "new",
      draftedReply: data.draftedReply ?? "",
      followUpDate: data.followUpDate ?? "",
      isDemo: data.isDemo ?? false,
      sessionId: data.sessionId,
      createdAt: now,
      updatedAt: now,
    };
    mem.leads.set(lead.id, lead);
    mem.activities.set(lead.id, [
      {
        id: newId(),
        leadId: lead.id,
        type: "created",
        text: `Enquiry captured from ${data.source.replace(/_/g, " ")}.`,
        createdAt: now,
      },
    ]);
    return lead;
  }

  await ensureSession(data.sessionId);
  const { data: row, error } = await getSupabase().from("leads").insert(leadToRow(data)).select().single();
  if (error) throw new Error(`Supabase insert lead failed: ${error.message}`);
  const lead = rowToLead(row);
  await addActivity(lead.id, data.sessionId, "created", `Enquiry captured from ${data.source.replace(/_/g, " ")}.`);
  return lead;
}

/** Bulk insert for demo seeding and CSV import (chunked to stay under request limits). */
export async function createLeadsBulk(rows: LeadInput[], chunkSize = 50): Promise<number> {
  if (rows.length === 0) return 0;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    if (storageMode() === "memory") {
      for (const row of chunk) {
        await createLead(row);
        inserted++;
      }
      continue;
    }
    await ensureSession(chunk[0].sessionId);
    const { error } = await getSupabase().from("leads").insert(chunk.map(leadToRow));
    if (error) throw new Error(`Supabase bulk insert failed: ${error.message}`);
    inserted += chunk.length;
  }
  return inserted;
}

export async function updateLead(id: string, sessionId: string, patch: Record<string, unknown>): Promise<UpdateResult> {
  const columnMap: Record<string, string> = {
    name: "name",
    email: "email",
    phone: "phone",
    countryInterested: "country_interested",
    courseInterested: "course_interested",
    intake: "intake",
    budget: "budget",
    englishTest: "english_test",
    englishScore: "english_score",
    educationLevel: "education_level",
    gpa: "gpa",
    notes: "notes",
    status: "status",
    draftedReply: "drafted_reply",
    followUpDate: "follow_up_date",
    rawText: "raw_text",
    source: "source",
  };

  if (storageMode() === "memory") {
    const existing = mem.leads.get(id);
    if (!existing || !memLeadVisible(existing, sessionId)) return { ok: false, reason: "not_found" };
    if (existing.isDemo) return { ok: false, reason: "protected" };
    const updated: Lead = { ...existing, updatedAt: new Date().toISOString() };
    for (const [key, value] of Object.entries(patch)) {
      const column = columnMap[key];
      if (!column) continue;
      if (key === "followUpDate") updated.followUpDate = value ? String(value) : "";
      else (updated as unknown as Record<string, unknown>)[key] = value;
    }
    mem.leads.set(id, updated);
    const activities = mem.activities.get(id) ?? [];
    if (patch.status && patch.status !== existing.status) {
      activities.unshift({
        id: newId(),
        leadId: id,
        type: "status_change",
        text: `Status changed from ${existing.status} to ${String(patch.status)}.`,
        createdAt: updated.updatedAt,
      });
    }
    if (patch.note) {
      activities.unshift({ id: newId(), leadId: id, type: "note", text: String(patch.note), createdAt: updated.updatedAt });
    }
    if (patch.replySent) {
      activities.unshift({ id: newId(), leadId: id, type: "reply_sent", text: "Reply marked as sent to student.", createdAt: updated.updatedAt });
    }
    mem.activities.set(id, activities);
    return { ok: true, lead: updated };
  }

  const existing = await getLead(id, sessionId);
  if (!existing) return { ok: false, reason: "not_found" };
  if (existing.isDemo) return { ok: false, reason: "protected" };

  const update: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    const column = columnMap[key];
    if (!column) continue;
    update[column] = key === "followUpDate" ? (value ? String(value) : null) : value;
  }
  if (Object.keys(update).length > 0) {
    const { data, error } = await getSupabase()
      .from("leads")
      .update(update)
      .eq("id", id)
      .eq("session_id", sessionId)
      .select()
      .single();
    if (error) throw new Error(`Supabase update lead failed: ${error.message}`);
    const lead = rowToLead(data);
    if (patch.status && patch.status !== existing.status) {
      await addActivity(id, sessionId, "status_change", `Status changed from ${existing.status} to ${String(patch.status)}.`);
    }
    if (patch.note) await addActivity(id, sessionId, "note", String(patch.note));
    if (patch.replySent) await addActivity(id, sessionId, "reply_sent", "Reply marked as sent to student.");
    return { ok: true, lead };
  }
  return { ok: true, lead: existing };
}

export async function deleteLead(id: string, sessionId: string): Promise<{ ok: boolean; reason?: "not_found" | "protected" }> {
  if (storageMode() === "memory") {
    const existing = mem.leads.get(id);
    if (!existing || (!existing.isDemo && existing.sessionId !== sessionId)) return { ok: false, reason: "not_found" };
    if (existing.isDemo) return { ok: false, reason: "protected" };
    mem.leads.delete(id);
    mem.activities.delete(id);
    return { ok: true };
  }
  const existing = await getLead(id, sessionId);
  if (!existing) return { ok: false, reason: "not_found" };
  if (existing.isDemo) return { ok: false, reason: "protected" };
  const { error } = await getSupabase().from("leads").delete().eq("id", id).eq("session_id", sessionId);
  if (error) throw new Error(`Supabase delete lead failed: ${error.message}`);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Activities                                                         */
/* ------------------------------------------------------------------ */

export async function addActivity(leadId: string, sessionId: string, type: Activity["type"], text: string): Promise<Activity> {
  if (storageMode() === "memory") {
    const activity: Activity = { id: newId(), leadId, type, text, createdAt: new Date().toISOString() };
    const list = mem.activities.get(leadId) ?? [];
    list.unshift(activity);
    mem.activities.set(leadId, list);
    return activity;
  }
  const { data, error } = await getSupabase()
    .from("activities")
    .insert({ lead_id: leadId, session_id: sessionId, type, text })
    .select()
    .single();
  if (error) throw new Error(`Supabase insert activity failed: ${error.message}`);
  return { id: data.id, leadId: data.lead_id, type: data.type, text: data.text, createdAt: data.created_at };
}

export async function listActivities(leadId: string): Promise<Activity[]> {
  if (storageMode() === "memory") return mem.activities.get(leadId) ?? [];
  const { data, error } = await getSupabase()
    .from("activities")
    .select("*")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Supabase list activities failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    leadId: row.lead_id,
    type: row.type,
    text: row.text,
    createdAt: row.created_at,
  }));
}

/* ------------------------------------------------------------------ */
/* Demo data + session helpers                                        */
/* ------------------------------------------------------------------ */

export async function demoLeadCount(): Promise<number> {
  if (storageMode() === "memory") {
    let count = 0;
    for (const lead of mem.leads.values()) if (lead.isDemo) count++;
    return count;
  }
  const { count, error } = await getSupabase().from("leads").select("id", { count: "exact", head: true }).eq("is_demo", true);
  if (error) throw new Error(`Supabase demo count failed: ${error.message}`);
  return count ?? 0;
}

export async function deleteDemoLeads(): Promise<void> {
  if (storageMode() === "memory") {
    for (const [id, lead] of mem.leads) {
      if (lead.isDemo) {
        mem.leads.delete(id);
        mem.activities.delete(id);
      }
    }
    return;
  }
  const { error } = await getSupabase().from("leads").delete().eq("is_demo", true);
  if (error) throw new Error(`Supabase demo delete failed: ${error.message}`);
}

export async function sessionStats(sessionId: string): Promise<{ ownLeads: number; demoLeads: number; expiresAt: string | null }> {
  if (storageMode() === "memory") {
    let own = 0;
    let demo = 0;
    for (const lead of mem.leads.values()) {
      if (lead.isDemo) demo++;
      else if (lead.sessionId === sessionId) own++;
    }
    const expiry = mem.sessions.get(sessionId);
    return { ownLeads: own, demoLeads: demo, expiresAt: expiry && Number.isFinite(expiry) ? new Date(expiry).toISOString() : null };
  }
  const sb = getSupabase();
  const [{ count: own }, demo] = await Promise.all([
    sb.from("leads").select("id", { count: "exact", head: true }).eq("session_id", sessionId).eq("is_demo", false),
    demoLeadCount(),
  ]);
  const { data } = await sb.from("sessions").select("expires_at").eq("id", sessionId).maybeSingle();
  return { ownLeads: own ?? 0, demoLeads: demo, expiresAt: data?.expires_at && data.expires_at !== "infinity" ? data.expires_at : null };
}

/** Deletes everything owned by this browser session. Demo leads are untouched. */
export async function clearSession(sessionId: string): Promise<void> {
  if (storageMode() === "memory") {
    mem.sessions.delete(sessionId);
    for (const [id, lead] of mem.leads) {
      if (!lead.isDemo && lead.sessionId === sessionId) {
        mem.leads.delete(id);
        mem.activities.delete(id);
      }
    }
    return;
  }
  // session -> leads -> activities cascade in the schema
  const { error } = await getSupabase().from("sessions").delete().eq("id", sessionId);
  if (error) throw new Error(`Supabase clear session failed: ${error.message}`);
}

export async function existingContacts(sessionId: string): Promise<{ emails: Set<string>; phones: Set<string> }> {
  const leads = await listLeads(sessionId);
  const emails = new Set(leads.filter((l) => l.email).map((l) => l.email.toLowerCase()));
  const phones = new Set(leads.filter((l) => l.phone).map((l) => l.phone.replace(/\D/g, "")));
  return { emails, phones };
}
