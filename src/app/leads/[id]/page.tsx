"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Card, Badge, Button, Input, Textarea, Select } from "@/components/ui";
import type { Lead, Activity } from "@/lib/types";
import { STATUS_LABELS, STATUS_ORDER, PRIORITY_COLORS, SOURCE_LABELS } from "@/lib/types";
import { ArrowLeft, Send, Trash2, Save } from "lucide-react";
import Link from "next/link";

export default function LeadDetail() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const searchParams = useSearchParams();
  const fallback = searchParams.get("fallback") === "1";
  const [lead, setLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);

  async function load() {
    const res = await fetch(`/api/leads/${id}`);
    const data = await res.json();
    if (data.error) { router.push("/leads"); return; }
    setLead(data.lead);
    setActivities(data.activities);
    setDraft(data.lead.draftedReply);
    setStatus(data.lead.status);
    setFollowUp(data.lead.followUpDate);
  }
  useEffect(() => { load(); }, [id]);

  async function save() {
    setSaving(true);
    await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draftedReply: draft, status, followUpDate: followUp }),
    });
    await load();
    setSaving(false);
  }

  async function sendReply() {
    setSending(true);
    await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draftedReply: draft, status: "contacted", replySent: true }),
    });
    await load();
    setSending(false);
  }

  async function addNote() {
    if (!note.trim()) return;
    await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    setNote("");
    await load();
  }

  async function remove() {
    if (!confirm("Delete this lead?")) return;
    await fetch(`/api/leads/${id}`, { method: "DELETE" });
    router.push("/leads");
  }

  if (!lead) return <div className="p-8 text-muted-foreground">Loading...</div>;

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/leads" className="text-muted-foreground hover:text-foreground"><ArrowLeft size={18} /></Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold truncate">{lead.name || "Unnamed lead"}</h1>
          <div className="text-sm text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 mt-1">
            <span>{SOURCE_LABELS[lead.source]}</span>
            {lead.email && <span>{lead.email}</span>}
            {lead.phone && <span>{lead.phone}</span>}
            <span>Created {new Date(lead.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
        <Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority} · {lead.score}/100</Badge>
      </div>

      {fallback && (
        <div className="rounded-md border border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200 px-4 py-2 text-sm">
          Heuristic fallback used (Gemini unavailable). Results are best-effort.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: extracted data */}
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
              <Row label="English test" value={lead.englishTest ? `${lead.englishTest} ${lead.englishScore}` : ""} />
              <Row label="Education" value={lead.educationLevel} />
              <Row label="GPA" value={lead.gpa} />
            </dl>
            {lead.notes && <p className="mt-3 text-xs text-muted-foreground">{lead.notes}</p>}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-3">Pipeline</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Status</label>
                <Select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1">
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Follow-up date</label>
                <Input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="mt-1" />
              </div>
              <Button onClick={save} disabled={saving} className="w-full">
                <Save size={14} /> {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-2">Original enquiry</h2>
            <pre className="text-xs whitespace-pre-wrap font-mono text-muted-foreground bg-muted/40 rounded p-3 max-h-48 overflow-auto">{lead.rawText}</pre>
          </Card>
        </div>

        {/* Middle: drafted reply */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">AI-drafted reply</h2>
              <span className="text-xs text-muted-foreground">Edit before sending</span>
            </div>
            <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={16} className="font-sans text-sm" />
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="secondary" onClick={save} disabled={saving}>Save draft</Button>
              <Button onClick={sendReply} disabled={sending}>
                <Send size={14} /> {sending ? "Sending..." : "Mark as sent"}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-3">Activity timeline</h2>
            <div className="space-y-3 mb-4">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add a note..." />
              <div className="flex justify-end">
                <Button variant="secondary" onClick={addNote}>Add note</Button>
              </div>
            </div>
            <div className="space-y-3">
              {activities.map((a) => (
                <div key={a.id} className="flex gap-3">
                  <div className="h-2 w-2 rounded-full bg-primary mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()} · {a.type.replace("_", " ")}</div>
                    <div className="text-sm">{a.text}</div>
                  </div>
                </div>
              ))}
              {activities.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
            </div>
          </Card>

          <div className="flex justify-end">
            <Button variant="danger" onClick={remove}><Trash2 size={14} /> Delete lead</Button>
          </div>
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

