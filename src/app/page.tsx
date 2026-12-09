"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from "recharts";
import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Select, Spinner } from "@/components/ui";
import type { Lead, LeadPriority } from "@/lib/types";
import { PRIORITY_COLORS, SOURCE_LABELS, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { apiJson, formatMinutes } from "@/lib/client";

interface LeadsResponse {
  leads: Lead[];
  meta: { storage: "supabase" | "memory"; demoLeads: number; seeded: boolean };
}

interface SummaryResponse {
  summary: string;
  aggregated: { total: number };
  model: string;
  generatedAt: string;
}

export default function Dashboard() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [meta, setMeta] = useState<LeadsResponse["meta"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [country, setCountry] = useState("");
  const [priority, setPriority] = useState<"" | LeadPriority>("");
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [summarizing, setSummarizing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiJson<LeadsResponse>("/api/leads");
      setLeads(data.leads ?? []);
      setMeta(data.meta ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const countries = useMemo(
    () => Array.from(new Set(leads.map((lead) => lead.countryInterested).filter(Boolean))).sort(),
    [leads],
  );

  const filtered = useMemo(
    () =>
      leads.filter((lead) => {
        if (country && lead.countryInterested !== country) return false;
        if (priority && lead.priority !== priority) return false;
        const created = lead.createdAt.slice(0, 10);
        if (dateFrom && created < dateFrom) return false;
        if (dateTo && created > dateTo) return false;
        return true;
      }),
    [leads, country, priority, dateFrom, dateTo],
  );

  const statusData = useMemo(
    () => STATUS_ORDER.map((status) => ({ name: STATUS_LABELS[status], value: filtered.filter((lead) => lead.status === status).length })),
    [filtered],
  );

  const countryData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const lead of filtered) if (lead.countryInterested) counts[lead.countryInterested] = (counts[lead.countryInterested] ?? 0) + 1;
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  const weekly = useMemo(() => {
    const buckets: { name: string; leads: number }[] = [];
    const now = new Date();
    for (let i = 7; i >= 0; i--) {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (i * 7 + 6));
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      const count = filtered.filter((lead) => {
        const created = new Date(lead.createdAt);
        return created >= start && created < end;
      }).length;
      buckets.push({ name: `${start.getDate()} ${start.toLocaleString("en", { month: "short" })}`, leads: count });
    }
    return buckets;
  }, [filtered]);

  const today = new Date().toISOString().slice(0, 10);
  const active = (lead: Lead) => !["enrolled", "lost"].includes(lead.status);
  const dueFollowUps = useMemo(
    () =>
      filtered
        .filter((lead) => lead.followUpDate && lead.followUpDate <= today && active(lead))
        .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, today],
  );
  const overdue = dueFollowUps.filter((lead) => lead.followUpDate < today).length;
  const enrolled = filtered.filter((lead) => lead.status === "enrolled").length;
  const conversion = filtered.length ? Math.round((enrolled / filtered.length) * 100) : 0;
  const avgScore = filtered.length ? Math.round(filtered.reduce((sum, lead) => sum + lead.score, 0) / filtered.length) : 0;
  const totalMinutesSaved = leads.length * 3;
  const filtersActive = Boolean(dateFrom || dateTo || country || priority);

  async function runSummary() {
    setSummarizing(true);
    setSummaryError("");
    try {
      const data = await apiJson<SummaryResponse>("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: dateFrom || undefined,
          to: dateTo || undefined,
          country: country || undefined,
        }),
      });
      setSummary(data);
    } catch (err) {
      setSummary(null);
      setSummaryError(err instanceof Error ? err.message : "The summary could not be generated.");
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Student enquiry pipeline — Northstar Overseas Education</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={runSummary} disabled={summarizing || loading || filtered.length === 0}>
            {summarizing ? "Summarizing…" : "AI summary"}
          </Button>
          <Link href="/intake"><Button>+ New enquiry</Button></Link>
        </div>
      </div>

      {meta?.storage === "memory" && (
        <Alert variant="warning" title="Demo storage is active">
          Supabase isn&apos;t configured, so data lives in server memory and resets on restart. Add real Supabase credentials in
          <code className="mx-1 rounded bg-black/10 px-1 dark:bg-white/10">.env.local</code> to persist data.
        </Alert>
      )}

      {error && (
        <Alert variant="error" title="Could not load leads" role="alert" onDismiss={() => setError("")}>
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="secondary" onClick={() => void load()}><RefreshCw size={14} /> Retry</Button>
          </div>
        </Alert>
      )}

      {summaryError && (
        <Alert variant="error" title="AI summary failed" role="alert" onDismiss={() => setSummaryError("")}>
          {summaryError}
        </Alert>
      )}

      {summary && (
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h2 className="font-semibold">AI summary</h2>
            <span className="text-xs text-muted-foreground">
              Aggregated stats only · {summary.aggregated.total} leads · {summary.model} · {new Date(summary.generatedAt).toLocaleString()}
            </span>
          </div>
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{summary.summary}</p>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground" htmlFor="from">From</label>
            <Input id="from" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="w-40" />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground" htmlFor="to">To</label>
            <Input id="to" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="w-40" />
          </div>
          <div className="lg:w-48">
            <label className="text-xs text-muted-foreground" htmlFor="country">Country</label>
            <Select id="country" value={country} onChange={(event) => setCountry(event.target.value)} className="mt-1">
              <option value="">All countries</option>
              {countries.map((option) => <option key={option} value={option}>{option}</option>)}
            </Select>
          </div>
          <div className="lg:w-40">
            <label className="text-xs text-muted-foreground" htmlFor="priority">Priority</label>
            <Select id="priority" value={priority} onChange={(event) => setPriority(event.target.value as "" | LeadPriority)} className="mt-1">
              <option value="">All priorities</option>
              <option value="hot">Hot</option>
              <option value="warm">Warm</option>
              <option value="cold">Cold</option>
            </Select>
          </div>
          <Button
            variant="ghost"
            onClick={() => { setDateFrom(""); setDateTo(""); setCountry(""); setPriority(""); }}
            disabled={!filtersActive}
          >
            Reset filters
          </Button>
        </div>
        {filtersActive && (
          <p className="text-xs text-muted-foreground mt-3">
            Showing {filtered.length} of {leads.length} leads — charts, KPIs and follow-ups update live with these filters.
          </p>
        )}
      </Card>

      <Card className="p-4 bg-accent/10 border-accent/30">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-3xl font-bold">
            <Clock className="text-accent-foreground" size={24} />
            {formatMinutes(totalMinutesSaved)}
          </div>
          <div>
            <div className="font-semibold text-sm">Manual work automated</div>
            <div className="text-xs text-muted-foreground">
              {leads.length} enquiries × 3 min of manual data entry, scoring and reply drafting
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Kpi label="Leads in view" value={filtered.length} sub={filtersActive ? `of ${leads.length} total` : undefined} />
        <Kpi label="Hot leads" value={filtered.filter((lead) => lead.priority === "hot").length} accent="text-red-600 dark:text-red-400" />
        <Kpi label="Overdue follow-ups" value={overdue} accent="text-amber-600 dark:text-amber-400" />
        <Kpi label="Enrolled" value={enrolled} sub={`${conversion}% conversion`} />
        <Kpi label="Average score" value={avgScore} sub="out of 100" />
      </div>

      {loading ? (
        <Card className="p-8"><Spinner label="Loading pipeline…" /></Card>
      ) : (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="p-4">
              <h2 className="font-semibold mb-3">Pipeline by status</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="value" name="Leads" fill="#1e3a8a" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4">
              <h2 className="font-semibold mb-3">Leads by country</h2>
              {countryData.length === 0 ? (
                <EmptyChart />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={countryData} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Leads" fill="#f59e0b" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-4">
            <h2 className="font-semibold mb-3">Enquiries over the last 8 weeks</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weekly} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="leads" name="Enquiries" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="p-4">
              <h2 className="font-semibold mb-3">Pipeline snapshot</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STATUS_ORDER.map((status) => {
                  const column = filtered.filter((lead) => lead.status === status);
                  return (
                    <div key={status} className="rounded-lg bg-muted/60 p-2 min-h-[88px]">
                      <div className="flex items-center justify-between mb-1 px-1">
                        <span className="text-xs font-semibold">{STATUS_LABELS[status]}</span>
                        <span className="text-xs text-muted-foreground">{column.length}</span>
                      </div>
                      {column.slice(0, 2).map((lead) => (
                        <Link key={lead.id} href={`/leads/${lead.id}`} className="block">
                          <div className="bg-card rounded border p-1.5 mb-1 hover:shadow-sm">
                            <div className="text-[11px] font-medium truncate">{lead.name || "Unnamed"}</div>
                            <div className="text-[10px] text-muted-foreground truncate">{lead.countryInterested || "—"} · {lead.score}</div>
                          </div>
                        </Link>
                      ))}
                      {column.length > 2 && (
                        <Link href="/leads" className="block text-[10px] text-muted-foreground text-center hover:underline">+{column.length - 2} more</Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold">Follow-ups due</h2>
                <span className="text-xs text-muted-foreground">{dueFollowUps.length} due · {overdue} overdue</span>
              </div>
              {dueFollowUps.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing due. Every active lead has a future follow-up.</p>
              ) : (
                <div className="divide-y max-h-80 overflow-auto">
                  {dueFollowUps.slice(0, 15).map((lead) => (
                    <Link key={lead.id} href={`/leads/${lead.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-muted/40 -mx-2 px-2 rounded">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate flex items-center gap-2">
                          {lead.name || "Unnamed"}
                          {lead.isDemo && <span className="text-[10px] uppercase text-muted-foreground">demo</span>}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {SOURCE_LABELS[lead.source]} · {lead.countryInterested || "—"} · {lead.courseInterested || "—"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority}</Badge>
                        <span className={`text-xs ${lead.followUpDate < today ? "text-red-600 dark:text-red-400 font-medium" : "text-muted-foreground"}`}>
                          {lead.followUpDate < today ? "Overdue" : lead.followUpDate}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {!loading && filtered.length === 0 && (
            <Card className="p-8 text-center">
              <AlertTriangle className="mx-auto mb-2 text-amber-500" size={20} />
              <p className="text-sm text-muted-foreground">No leads match these filters.</p>
              <Button variant="secondary" className="mt-3" onClick={() => { setDateFrom(""); setDateTo(""); setCountry(""); setPriority(""); }}>
                Clear filters
              </Button>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, accent, sub }: { label: string; value: number; accent?: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${accent ?? ""}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
    </Card>
  );
}

function EmptyChart() {
  return <div className="h-64 grid place-items-center text-sm text-muted-foreground">No country data for this filter.</div>;
}
