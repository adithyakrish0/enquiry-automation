"use client";

import { useState } from "react";
import { Card, Button, Input, Textarea, Select } from "@/components/ui";
import { useRouter } from "next/navigation";

type Mode = "paste" | "form";

export default function Intake() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("paste");
  const [source, setSource] = useState("whatsapp");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // form fields
  const [f, setF] = useState({
    name: "", email: "", phone: "", country: "", course: "", intake: "", budget: "",
    englishTest: "", englishScore: "", education: "", gpa: "", notes: "",
  });

  function setField(k: string, v: string) { setF((p) => ({ ...p, [k]: v })); }

  function buildRawFromForm() {
    const lines = [];
    if (f.name) lines.push(`Name: ${f.name}`);
    if (f.email) lines.push(`Email: ${f.email}`);
    if (f.phone) lines.push(`Phone: ${f.phone}`);
    if (f.country) lines.push(`Country interested: ${f.country}`);
    if (f.course) lines.push(`Course: ${f.course}`);
    if (f.intake) lines.push(`Intake: ${f.intake}`);
    if (f.budget) lines.push(`Budget: ${f.budget}`);
    if (f.englishTest) lines.push(`English test: ${f.englishTest} ${f.englishScore}`);
    if (f.education) lines.push(`Education: ${f.education}`);
    if (f.gpa) lines.push(`GPA: ${f.gpa}`);
    if (f.notes) lines.push(`Notes: ${f.notes}`);
    return lines.join("\n");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const text = mode === "paste" ? rawText.trim() : buildRawFromForm().trim();
    if (!text) { setError("Please enter enquiry details."); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: text, source: mode === "paste" ? source : "web_form" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      router.push(`/leads/${data.lead.id}${data.usedFallback ? "?fallback=1" : ""}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-6 md:p-8 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">New enquiry</h1>
        <p className="text-sm text-muted-foreground mt-1">Capture a messy enquiry. AI cleans, scores and drafts a reply.</p>
      </div>

      <div className="flex gap-2">
        <Button variant={mode === "paste" ? "primary" : "secondary"} onClick={() => setMode("paste")}>Paste text</Button>
        <Button variant={mode === "form" ? "primary" : "secondary"} onClick={() => setMode("form")}>Web form</Button>
      </div>

      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4">
          {mode === "paste" ? (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Source</label>
                <Select value={source} onChange={(e) => setSource(e.target.value)} className="mt-1">
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone notes</option>
                  <option value="web_form">Web form</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Paste the raw enquiry (WhatsApp/email/notes)</label>
                <Textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  rows={10}
                  placeholder={"Hi, I'm Priya. I want to do MS in Data Science in Canada. B.Tech CSE 2024, 8.2 CGPA. IELTS 7.0. Budget 25 lakh. Sep 2026 intake. Email priya@gmail.com, phone +91 98765 43210"}
                  className="mt-1 font-mono text-xs"
                />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Name"><Input value={f.name} onChange={(e) => setField("name", e.target.value)} /></Field>
              <Field label="Email"><Input value={f.email} onChange={(e) => setField("email", e.target.value)} /></Field>
              <Field label="Phone"><Input value={f.phone} onChange={(e) => setField("phone", e.target.value)} /></Field>
              <Field label="Country interested"><Input value={f.country} onChange={(e) => setField("country", e.target.value)} placeholder="Canada" /></Field>
              <Field label="Course / program"><Input value={f.course} onChange={(e) => setField("course", e.target.value)} placeholder="MS Data Science" /></Field>
              <Field label="Intake"><Input value={f.intake} onChange={(e) => setField("intake", e.target.value)} placeholder="Sep 2026" /></Field>
              <Field label="Budget"><Input value={f.budget} onChange={(e) => setField("budget", e.target.value)} placeholder="25 lakh" /></Field>
              <Field label="English test"><Input value={f.englishTest} onChange={(e) => setField("englishTest", e.target.value)} placeholder="IELTS" /></Field>
              <Field label="Score"><Input value={f.englishScore} onChange={(e) => setField("englishScore", e.target.value)} placeholder="7.0" /></Field>
              <Field label="Education"><Input value={f.education} onChange={(e) => setField("education", e.target.value)} placeholder="B.Tech CSE 2024" /></Field>
              <Field label="GPA"><Input value={f.gpa} onChange={(e) => setField("gpa", e.target.value)} placeholder="8.2" /></Field>
              <Field label="Notes" className="md:col-span-2"><Textarea value={f.notes} onChange={(e) => setField("notes", e.target.value)} rows={3} /></Field>
            </div>
          )}

          {error && <div className="text-sm text-destructive">{error}</div>}

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Processing with AI..." : "Process enquiry"}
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