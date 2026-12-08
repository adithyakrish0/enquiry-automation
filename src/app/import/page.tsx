"use client";

import { useState, useRef } from "react";
import { Card, Button } from "@/components/ui";
import { Input } from "@/components/ui";

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<any>(null);
  const [importing, setImporting] = useState(false);
  const [paste, setPaste] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function doImport() {
    setImporting(true);
    const fd = new FormData();
    if (file) fd.append("file", file);
    else fd.append("text", paste);
    const res = await fetch("/api/import", { method: "POST", body: fd });
    const data = await res.json();
    setReport(data.report);
    setImporting(false);
  }

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">CSV Import / Export</h1>

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Import CSV</h2>
        <p className="text-sm text-muted-foreground">Upload a CSV with columns like name,email,phone,country,course,intake,budget. Each row is cleaned by AI.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        <div className="text-xs text-muted-foreground">or paste CSV text:</div>
        <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} className="w-full rounded-md border bg-card px-3 py-2 text-xs font-mono" />
        <Button onClick={doImport} disabled={importing || (!file && !paste.trim())}>
          {importing ? "Importing..." : "Import"}
        </Button>
        {report && (
          <div className="text-sm bg-muted/40 rounded p-3">
            <div>Total: {report.total} · Imported: {report.imported} · Skipped: {report.skipped}</div>
            {report.errors?.length > 0 && <ul className="mt-2 text-xs text-destructive list-disc pl-4">{report.errors.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul>}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Export</h2>
        <p className="text-sm text-muted-foreground">Download all your leads as CSV.</p>
        <a href="/api/export"><Button variant="secondary">Download CSV</Button></a>
      </Card>
    </div>
  );
}