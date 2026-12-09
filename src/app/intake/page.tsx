"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { MAX_ENQUIRY_LENGTH } from "@/lib/validation";
import type { LeadSource } from "@/lib/types";
import { loadPrefs } from "@/lib/prefs";
import { apiJson } from "@/lib/client";

type Mode = "paste" | "form";

interface CreateResponse {
  lead: { id: string };
  ai: { provider: string };
}

export default function Intake() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("paste");
  const [source, setSource] = useState<LeadSource>("whatsapp");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [counsellorName, setCounsellorName] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    country: "",
    course: "",
    intake: "",
    budget: "",
    englishTest: "",
    englishScore: "",
    education: "",
    gpa: "",
    notes: "",
  });

  useEffect(() => {
    const prefs = loadPrefs();
    setSource(prefs.defaultSource);
    setCounsellorName(prefs.counsellorName);
  }, []);

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function buildRawFromForm() {
    const lines: string[] = [];
    if (form.name) lines.push(`Name: ${form.name}`);
    if (form.email) lines.push(`Email: ${form.email}`);
    if (form.phone) lines.push(`Phone: ${form.phone}`);
    if (form.country) lines.push(`Country interested: ${form.country}`);
    if (form.course) lines.push(`Course: ${form.course}`);
    if (form.intake) lines.push(`Intake: ${form.intake}`);
    if (form.budget) lines.push(`Budget: ${form.budget}`);
    if (form.englishTest) lines.push(`English test: ${form.englishTest} ${form.englishScore}`.trim());
    if (form.education) lines.push(`Education: ${form.education}`);
    if (form.gpa) lines.push(`GPA: ${form.gpa}`);
    if (form.notes) lines.push(`Notes: ${form.notes}`);
    return lines.join("\n");
  }

  const text = mode === "paste" ? rawText.trim() : buildRawFromForm().trim();
  const tooLong = text.length > MAX_ENQUIRY_LENGTH;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!text) {
      setError("Please enter the enquiry details first.");
      return;
    }
    if (tooLong) {
      setError(`The enquiry is too long (${text.length.toLocaleString()} characters). Keep it under ${MAX_ENQUIRY_LENGTH.toLocaleString()}.`);
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiJson<CreateResponse>("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: text,
          source: mode === "paste" ? source : "web_form",
          counsellorName: counsellorName || undefined,
        }),
      });
      router.push(`/leads/${data.lead.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The enquiry could not be processed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold">New enquiry</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Paste a messy enquiry — Gemini extracts the fields, the app scores it and drafts a reply.
        </p>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Input mode">
        <Button variant={mode === "paste" ? "primary" : "secondary"} onClick={() => setMode("paste")} role="tab" aria-selected={mode === "paste"}>
          Paste text
        </Button>
        <Button variant={mode === "form" ? "primary" : "secondary"} onClick={() => setMode("form")} role="tab" aria-selected={mode === "form"}>
          Web form
        </Button>
      </div>

      {error && (
        <Alert variant="error" title="Enquiry not processed" role="alert" onDismiss={() => setError("")}>
          {error}
        </Alert>
      )}

      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4">
          {mode === "paste" ? (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground" htmlFor="source">Source</label>
                <Select id="source" value={source} onChange={(event) => setSource(event.target.value as LeadSource)} className="mt-1">
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone notes</option>
                  <option value="web_form">Web form</option>
                  <option value="walk_in">Walk-in</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground" htmlFor="raw">Raw enquiry (WhatsApp / email / notes)</label>
                <Textarea
                  id="raw"
                  value={rawText}
                  onChange={(event) => setRawText(event.target.value)}
                  rows={10}
                  placeholder={"Hi, I'm Priya. I want to do MS in Data Science in Canada. B.Tech CSE 2024, 8.2 CGPA. IELTS 7.0. Budget 25 lakh. Sep 2027 intake. Email priya@gmail.com, phone +91 98765 43210"}
                  className="mt-1 font-mono text-xs"
                />
                <div className={`text-xs mt-1 ${tooLong ? "text-destructive" : "text-muted-foreground"}`}>
                  {rawText.length.toLocaleString()} / {MAX_ENQUIRY_LENGTH.toLocaleString()} characters
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Name"><Input value={form.name} onChange={(e) => setField("name", e.target.value)} /></Field>
              <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setField("email", e.target.value)} /></Field>
              <Field label="Phone"><Input value={form.phone} onChange={(e) => setField("phone", e.target.value)} /></Field>
              <Field label="Country interested"><Input value={form.country} onChange={(e) => setField("country", e.target.value)} placeholder="Canada" /></Field>
              <Field label="Course / program"><Input value={form.course} onChange={(e) => setField("course", e.target.value)} placeholder="MS Data Science" /></Field>
              <Field label="Intake"><Input value={form.intake} onChange={(e) => setField("intake", e.target.value)} placeholder="Sep 2027" /></Field>
              <Field label="Budget"><Input value={form.budget} onChange={(e) => setField("budget", e.target.value)} placeholder="25 lakh" /></Field>
              <Field label="English test"><Input value={form.englishTest} onChange={(e) => setField("englishTest", e.target.value)} placeholder="IELTS" /></Field>
              <Field label="Test score"><Input value={form.englishScore} onChange={(e) => setField("englishScore", e.target.value)} placeholder="7.0" /></Field>
              <Field label="Education"><Input value={form.education} onChange={(e) => setField("education", e.target.value)} placeholder="B.Tech CSE 2024" /></Field>
              <Field label="GPA"><Input value={form.gpa} onChange={(e) => setField("gpa", e.target.value)} placeholder="8.2" /></Field>
              <Field label="Notes" className="md:col-span-2">
                <Textarea value={form.notes} onChange={(e) => setField("notes", e.target.value)} rows={3} />
              </Field>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-muted-foreground">
              {counsellorName ? `Replies will be signed by ${counsellorName}.` : "Set a counsellor name in Settings to personalise replies."}
            </p>
            <Button type="submit" disabled={submitting || !text || tooLong}>
              {submitting ? "Processing with Gemini…" : "Process enquiry"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
