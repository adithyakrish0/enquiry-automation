"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Download, FileUp } from "lucide-react";
import { Alert, Button, Card, Td, Th } from "@/components/ui";
import { apiJson } from "@/lib/client";

interface ImportReport {
  total: number;
  imported: number;
  skipped: number;
  duplicates: number;
  truncated: boolean;
  columns: { detected: string[]; ignored: string[]; missing: string[] };
  errors: { row: number; reason: string }[];
  warnings: { row: number; field: string; message: string }[];
  fieldFill: Record<string, number>;
}

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  countryInterested: "Country",
  courseInterested: "Course",
  intake: "Intake",
  budget: "Budget",
  englishTest: "English test",
  educationLevel: "Education",
  gpa: "GPA",
};

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [paste, setPaste] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function doImport() {
    setImporting(true);
    setError("");
    setReport(null);
    try {
      const formData = new FormData();
      if (file) formData.append("file", file);
      else formData.append("text", paste);
      const data = await apiJson<{ report: ImportReport }>("/api/import", { method: "POST", body: formData });
      setReport(data.report);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "The CSV could not be imported.");
    } finally {
      setImporting(false);
    }
  }

  const rowsForReport = report
    ? [
        ...report.errors.map((entry) => ({ row: entry.row, status: "Skipped", detail: entry.reason })),
        ...report.warnings.map((entry) => ({ row: entry.row, status: "Cleaned", detail: `${entry.field}: ${entry.message}` })),
      ].sort((a, b) => a.row - b.row || a.status.localeCompare(b.status))
    : [];

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold">CSV import / export</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Import cleans, de-duplicates and scores every row, then reports exactly what changed. Export downloads all leads shown in this
          browser session.
        </p>
      </div>

      {error && <Alert variant="error" title="Import failed" role="alert" onDismiss={() => setError("")}>{error}</Alert>}

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Import CSV</h2>
        <p className="text-sm text-muted-foreground">
          Accepted columns (aliases supported): name, email, phone, country, course, intake, budget, englishTest, englishScore, education, gpa, status, source, notes, createdAt. Up to 500 rows / 2 MB per file.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted/70"
          aria-label="Choose a CSV file"
        />
        <div>
          <label className="text-xs font-medium text-muted-foreground" htmlFor="csv-text">or paste CSV text</label>
          <textarea
            id="csv-text"
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            rows={6}
            placeholder={"name,email,phone,country,course,intake,budget\nAsha Menon,asha@example.com,+91 98765 43210,Canada,MS Data Science,Sep 2027,25 lakh"}
            className="mt-1 w-full rounded-md border bg-card px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={doImport} disabled={importing || (!file && !paste.trim())}>
            <FileUp size={14} /> {importing ? "Importing…" : "Import"}
          </Button>
          {(file || paste) && <Button variant="ghost" onClick={() => { setFile(null); setPaste(""); if (fileRef.current) fileRef.current.value = ""; }}>Clear</Button>}
        </div>
      </Card>

      {report && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Cleaning report</h2>
            <Link href="/leads"><Button variant="secondary">View imported leads</Button></Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Rows read" value={report.total} />
            <Stat label="Imported" value={report.imported} />
            <Stat label="Skipped" value={report.skipped} />
            <Stat label="Duplicates" value={report.duplicates} />
          </div>

          {report.truncated && <Alert variant="warning">Only the first 500 rows were processed. Split the file to import the rest.</Alert>}

          <div className="text-xs text-muted-foreground space-y-1">
            <div><span className="font-medium text-foreground">Detected columns:</span> {report.columns.detected.join(", ") || "none"}</div>
            {report.columns.ignored.length > 0 && <div><span className="font-medium text-foreground">Ignored columns:</span> {report.columns.ignored.join(", ")}</div>}
            {report.columns.missing.length > 0 && <div><span className="font-medium text-foreground">Not present:</span> {report.columns.missing.join(", ")}</div>}
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-2">Field fill rate</h3>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[420px] text-left">
                <thead className="bg-muted/60 border-b">
                  <tr><Th>Field</Th><Th>Rows with a value</Th><Th>Fill rate</Th></tr>
                </thead>
                <tbody className="divide-y">
                  {Object.entries(FIELD_LABELS).map(([field, label]) => {
                    const filled = report.fieldFill[field] ?? 0;
                    const rate = report.imported ? Math.round((filled / report.imported) * 100) : 0;
                    return (
                      <tr key={field}>
                        <Td>{label}</Td>
                        <Td>{filled}</Td>
                        <Td>{rate}%</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-2">Row details</h3>
            {rowsForReport.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cleaning issues. Every imported row was already valid.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border max-h-80 overflow-y-auto">
                <table className="w-full min-w-[520px] text-left">
                  <thead className="bg-muted/60 border-b sticky top-0">
                    <tr><Th>Row</Th><Th>Status</Th><Th>Detail</Th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {rowsForReport.map((entry, index) => (
                      <tr key={`${entry.row}-${index}`}>
                        <Td>{entry.row > 0 ? entry.row : "—"}</Td>
                        <Td>
                          <span className={entry.status === "Skipped" ? "text-destructive" : "text-amber-600 dark:text-amber-400"}>{entry.status}</span>
                        </Td>
                        <Td>{entry.detail}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Export</h2>
        <p className="text-sm text-muted-foreground">
          Download every lead in this session (including demo leads, marked in an <code>isDemo</code> column) as a UTF-8 CSV that opens
          cleanly in Excel.
        </p>
        <a href="/api/export" download>
          <Button variant="secondary"><Download size={14} /> Download CSV</Button>
        </a>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
