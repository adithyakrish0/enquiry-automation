"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Save, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Select, Spinner } from "@/components/ui";
import ThemeToggle from "@/components/theme-toggle";
import { loadPrefs, savePrefs, type Prefs } from "@/lib/prefs";
import { apiJson, formatDate } from "@/lib/client";
import { SOURCE_LABELS, SOURCE_ORDER, type LeadSource } from "@/lib/types";

interface SessionResponse {
  sessionId: string;
  storage: "supabase" | "memory";
  ai: { configured: boolean; model: string };
  ownLeads: number;
  demoLeads: number;
  expiresAt: string | null;
}

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<Prefs>({ counsellorName: "", defaultSource: "whatsapp" });
  const [saved, setSaved] = useState(false);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSession(await apiJson<SessionResponse>("/api/session"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load session details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPrefs(loadPrefs());
    void loadSession();
  }, [loadSession]);

  function save() {
    savePrefs({ ...prefs, counsellorName: prefs.counsellorName.trim().slice(0, 80) });
    setSaved(true);
    setNotice("Preferences saved in this browser.");
    window.setTimeout(() => setSaved(false), 2500);
  }

  async function clearMyData() {
    if (!window.confirm("Delete every lead and note created in this browser session? Demo leads stay.")) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      await apiJson("/api/session", { method: "DELETE" });
      setNotice("Your session data was deleted. Demo leads are untouched.");
      await loadSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your data could not be cleared.");
    } finally {
      setWorking(false);
    }
  }

  async function resetDemo() {
    if (!window.confirm("Rebuild the 150 demo leads? This only affects demo data.")) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await apiJson<{ seeded: boolean; count: number }>("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      setNotice(`Demo data rebuilt: ${result.count} sample leads.`);
      await loadSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo data could not be rebuilt.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Counsellor preferences, theme and your session data.</p>
      </div>

      {error && <Alert variant="error" title="Something went wrong" role="alert" onDismiss={() => setError("")}>{error}</Alert>}
      {notice && <Alert variant="success" onDismiss={() => setNotice("")}>{notice}</Alert>}

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Counsellor profile</h2>
        <div>
          <label className="text-xs font-medium text-muted-foreground" htmlFor="counsellor">Counsellor name (signs AI-drafted replies)</label>
          <Input
            id="counsellor"
            value={prefs.counsellorName}
            onChange={(event) => setPrefs((current) => ({ ...current, counsellorName: event.target.value }))}
            placeholder="e.g. Ananya Rao"
            className="mt-1"
            maxLength={80}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground" htmlFor="default-source">Default enquiry source</label>
          <Select
            id="default-source"
            value={prefs.defaultSource}
            onChange={(event) => setPrefs((current) => ({ ...current, defaultSource: event.target.value as LeadSource }))}
            className="mt-1"
          >
            {SOURCE_ORDER.map((source) => <option key={source} value={source}>{SOURCE_LABELS[source]}</option>)}
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={save}><Save size={14} /> Save preferences</Button>
          {saved && <span className="text-xs text-emerald-600 dark:text-emerald-400">Saved</span>}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Appearance</h2>
            <p className="text-sm text-muted-foreground mt-1">Theme is stored per browser; the system preference is used until you choose.</p>
          </div>
          <ThemeToggle className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted" showLabel />
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Your session</h2>
          <Button variant="ghost" onClick={() => void loadSession()} disabled={loading}><RefreshCw size={14} /> Refresh</Button>
        </div>
        {loading ? (
          <Spinner label="Checking session…" />
        ) : session ? (
          <>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Browser session</dt>
                <dd className="font-mono text-xs break-all">{session.sessionId.slice(0, 8)}…{session.sessionId.slice(-4)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Storage</dt>
                <dd>
                  <Badge className={session.storage === "supabase" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200" : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"}>
                    {session.storage === "supabase" ? "Supabase Postgres" : "In-memory (demo)"}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Gemini extraction</dt>
                <dd>
                  <Badge className={session.ai.configured ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200" : "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"}>
                    {session.ai.configured ? `Configured · ${session.ai.model}` : "Not configured"}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Session expires</dt>
                <dd>{session.expiresAt ? formatDate(session.expiresAt) : "24h after last activity"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Your leads</dt>
                <dd>{session.ownLeads}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Demo leads (shared, read-only)</dt>
                <dd>{session.demoLeads}</dd>
              </div>
            </dl>
            {session.storage === "memory" && (
              <Alert variant="warning">
                Supabase isn&apos;t configured, so data is kept in server memory and is lost when the server restarts. Add
                <code className="mx-1 rounded bg-black/10 px-1 dark:bg-white/10">NEXT_PUBLIC_SUPABASE_URL</code> and
                <code className="mx-1 rounded bg-black/10 px-1 dark:bg-white/10">SUPABASE_SERVICE_ROLE_KEY</code> to persist.
              </Alert>
            )}
            {!session.ai.configured && (
              <Alert variant="warning">
                Lead extraction needs a real <code className="mx-1 rounded bg-black/10 px-1 dark:bg-white/10">GEMINI_API_KEY</code>. Without it,
                new enquiries return an honest error instead of a guessed result.
              </Alert>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void resetDemo()} disabled={working}>
                <RefreshCw size={14} /> Rebuild demo data
              </Button>
              <Button variant="danger" onClick={() => void clearMyData()} disabled={working}>
                <Trash2 size={14} /> Clear my session data
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Session details unavailable.</p>
        )}
      </Card>

      <Card className="p-5 space-y-2">
        <h2 className="font-semibold">Privacy</h2>
        <p className="text-sm text-muted-foreground">
          Leads are scoped to an anonymous cookie session and deleted 24 hours after your last activity. The 150 demo leads are shared and
          read-only. AI summaries receive aggregated counts only — never names, emails or phone numbers.{" "}
          <Link href="/import" className="underline">Export your data</Link> at any time.
        </p>
      </Card>
    </div>
  );
}
