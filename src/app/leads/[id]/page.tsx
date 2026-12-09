"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock, Save, Send, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Select, Spinner, Textarea } from "@/components/ui";
import type { Activity, Lead } from "@/lib/types";
import { PRIORITY_COLORS, SOURCE_LABELS, STATUS_BADGE, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { apiJson, formatDate } from "@/lib/client";
import { scoreBreakdown } from "@/lib/scoring";

export default function LeadDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();

  const [lead, setLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [missing, setMissing] = useState(false);

  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [working, setWorking] = useState(false);

  const readOnly = Boolean(lead?.isDemo);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiJson<{ lead: Lead; activities: Activity[] }>(`/api/leads/${id}`);
      setLead(data.lead);
      setActivities(data.activities ?? []);
      setDraft(data.lead.draftedReply);
      setStatus(data.lead.status);
      setFollowUp(data.lead.followUpDate);
    } catch (err) {
      const failure = err as { status?: number; message?: string };
      if (failure.status === 404) {
        setMissing(true);
      } else {
        setError(failure.message || "Could not load this lead.");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const breakdown = useMemo(
    () =>
      lead
        ? scoreBreakdown({
            name: lead.name,
            email: lead.email,
            phone: lead.phone,
            countryInterested: lead.countryInterested,
            courseInterested: lead.courseInterested,
            intake: lead.intake,
            budget: lead.budget,
            englishTest: lead.englishTest,
            englishScore: lead.englishScore,
            educationLevel: lead.educationLevel,
            gpa: lead.gpa,
            rawText: lead.rawText,
          })
        : [],
    [lead],
  );

  async function patch(body: Record<string, unknown>, successMessage: string) {
    setError("");
    setNotice("");
    try {
      await apiJson(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await load();
      setNotice(successMessage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change could not be saved.");
    }
  }

  async function save() {
    setSaving(true);
    await patch({ draftedReply: draft, status, followUpDate: followUp }, "Changes saved.");
    setSaving(false);
  }

  async function sendReply() {
    if (!draft.trim()) {
      setError("Write a reply before marking it as sent.");
      return;
    }
    setSending(true);
    await patch({ draftedReply: draft, status: lead?.status === "new" ? "contacted" : status, replySent: true }, "Reply marked as sent.");
    setSending(false);
  }

  async function addNote() {
    if (!note.trim()) return;
    await patch({ note: note.trim() }, "Note added.");
    setNote("");
  }

  async function remove() {
    if (!window.confirm("Delete this lead and its activity history?")) return;
    setWorking(true);
    setError("");
    try {
      await apiJson(`/api/leads/${id}`, { method: "DELETE" });
      router.push("/leads");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The lead could not be deleted.");
      setWorking(false);
    }
  }

  if (loading) return <div className="p-8"><Spinner label="Loading lead…" /></div>;

  if (missing) {
    return (
      <div className="p-6 md:p-8 max-w-2xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold">Lead not found</h1>
        <p className="text-sm text-muted-foreground">This lead doesn&apos;t exist, belongs to another browser session, or was removed by the 24-hour cleanup.</p>
        <Link href="/leads"><Button>Back to leads</Button></Link>
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="p-6 md:p-8 max-w-2xl mx-auto space-y-3">
        <Alert variant="error" title="Could not load this lead" role="alert">{error || "Unknown error."}</Alert>
        <Button onClick={() => void load()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <Link href="/leads" className="text-muted-foreground hover:text-foreground mt-1" aria-label="Back to leads"><ArrowLeft size={18} /></Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold truncate">{lead.name || "Unnamed lead"}</h1>
          <div className="text-sm text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 mt-1">
            <span>{SOURCE_LABELS[lead.source]}</span>
            {lead.email && <span className="break-all">{lead.email}</span>}
            {lead.phone && <span>{lead.phone}</span>}
            <span>Created {formatDate(lead.createdAt)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={STATUS_BADGE[lead.status]}>{STATUS_LABELS[lead.status]}</Badge>
          <Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority} · {lead.score}/100</Badge>
        </div>
      </div>

      {readOnly && (
        <Alert variant="info" title="Demo lead — read only">
          This lead is part of the sample data every visitor sees. Create your own enquiry to edit, move or delete a lead.
        </Alert>
      )}
      {error && <Alert variant="error" title="Something didn't save" role="alert" onDismiss={() => setError("")}>{error}</Alert>}
      {notice && <Alert variant="success" onDismiss={() => setNotice("")}>{notice}</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-1 space-y-4">
          <Card className="p-4">
            <h2 className="font-semibold mb-3">Extracted lead record</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Name" value={lead.name} />
              <Row label="Email" value={lead.email} />
              <Row label="Phone" value={lead.phone} />
              <Row label="Country" value={lead.countryInterested} />
              <Row label="Course" value={lead.courseInterested} />
              <Row label="Intake" value={lead.intake} />
              <Row label="Budget" value={lead.budget} />
              <Row label="English test" value={lead.englishTest ? `${lead.englishTest} ${lead.englishScore}`.trim() : ""} />
              <Row label="Education" value={lead.educationLevel} />
              <Row label="GPA" value={lead.gpa} />
            </dl>
            {lead.notes && <p className="mt-3 text-xs text-muted-foreground">{lead.notes}</p>}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-3">Pipeline</h2>
            {readOnly ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Lock size={14} /> Status and follow-up are locked on demo leads.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground" htmlFor="status">Status</label>
                  <Select id="status" value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1">
                    {STATUS_ORDER.map((option) => <option key={option} value={option}>{STATUS_LABELS[option]}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground" htmlFor="follow">Follow-up date</label>
                  <Input id="follow" type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className="mt-1" />
                </div>
                <Button onClick={save} disabled={saving} className="w-full">
                  <Save size={14} /> {saving ? "Saving…" : "Save changes"}
                </Button>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold">Score {lead.score}/100</h2>
              <span className="text-xs text-muted-foreground">computed in code</span>
            </div>
            <ul className="text-xs space-y-1">
              {breakdown.map((part) => (
                <li key={part.label} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{part.label}</span>
                  <span className="font-medium">+{part.points}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground mt-2">Priority thresholds: hot ≥ 75, warm ≥ 45, cold below.</p>
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-2">Original enquiry</h2>
            <pre className="text-xs whitespace-pre-wrap font-mono text-muted-foreground bg-muted/40 rounded p-3 max-h-56 overflow-auto">{lead.rawText || "—"}</pre>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-semibold">Drafted reply</h2>
              <span className="text-xs text-muted-foreground">{readOnly ? "Read-only demo" : "Edit before sending"}</span>
            </div>
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={16}
              disabled={readOnly}
              aria-label="Drafted reply"
              className="font-sans text-sm"
            />
            {!readOnly && (
              <div className="flex flex-wrap justify-end gap-2 mt-3">
                <Button variant="secondary" onClick={save} disabled={saving || sending}>Save draft</Button>
                <Button onClick={sendReply} disabled={sending || saving}>
                  <Send size={14} /> {sending ? "Saving…" : "Mark as sent"}
                </Button>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-3">Activity timeline</h2>
            {!readOnly && (
              <div className="space-y-2 mb-4">
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="Add a note…" aria-label="New note" />
                <div className="flex justify-end">
                  <Button variant="secondary" onClick={addNote} disabled={!note.trim() || saving}>Add note</Button>
                </div>
              </div>
            )}
            {readOnly && activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sample lead — no activity history is stored for demo data.</p>
            ) : (
              <ol className="space-y-3">
                {activities.map((activity) => (
                  <li key={activity.id} className="flex gap-3">
                    <div className="h-2 w-2 rounded-full bg-primary mt-1.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">{new Date(activity.createdAt).toLocaleString()} · {activity.type.replace(/_/g, " ")}</div>
                      <div className="text-sm break-words">{activity.text}</div>
                    </div>
                  </li>
                ))}
                {activities.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
              </ol>
            )}
          </Card>

          {!readOnly && (
            <div className="flex justify-end">
              <Button variant="danger" onClick={remove} disabled={working}>
                <Trash2 size={14} /> {working ? "Deleting…" : "Delete lead"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-right font-medium truncate">{value || "—"}</dd>
    </div>
  );
}
