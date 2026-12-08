"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, Badge, Button } from "@/components/ui";
import { Input, Select } from "@/components/ui";
import type { Lead } from "@/lib/types";
import { STATUS_LABELS, STATUS_ORDER, PRIORITY_COLORS, SOURCE_LABELS } from "@/lib/types";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

type Stats = { total: number; byStatus: Record<string, number>; byPriority: Record<string, number>; byCountry: Record<string, number>; hot: number; warm: number; cold: number; overdue: number; enrolled: number; conversion: number; avgScore: number };

const COLORS = ["#1e3a8a", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

export default function Dashboard() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [country, setCountry] = useState("");
  const [summary, setSummary] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [timeSaved, setTimeSaved] = useState(0);

  async function load() {
    setLoading(true);
    const [l, s] = await Promise.all([
      fetch("/api/leads").then((r) => r.json()),
      fetch("/api/stats").then((r) => r.json()),
    ]);
    setLeads(l.leads ?? []);
    setStats(s);
    setLoading(false);
    // time saved: 3 min per lead automated (estimate)
    const saved = (l.leads ?? []).length * 3;
    setTimeSaved(saved);
  }

  useEffect(() => { load(); }, []);

  const countries = useMemo(() => Array.from(new Set(leads.map((l) => l.countryInterested).filter(Boolean))), [leads]);

  const filtered = useMemo(() => leads.filter((l) => {
    if (country && l.countryInterested !== country) return false;
    if (dateFrom && l.createdAt.slice(0, 10) < dateFrom) return false;
    if (dateTo && l.createdAt.slice(0, 10) > dateTo) return false;
    return true;
  }), [leads, country, dateFrom, dateTo]);

  const statusData = useMemo(() => STATUS_ORDER.map((s) => ({ name: STATUS_LABELS[s], value: filtered.filter((l) => l.status === s).length })), [filtered]);
  const countryData = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of filtered) if (l.countryInterested) m[l.countryInterested] = (m[l.countryInterested] || 0) + 1;
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const today = new Date().toISOString().slice(0, 10);
  const dueFollowUps = filtered.filter((l) => l.followUpDate && l.followUpDate <= today && !["enrolled", "lost"].includes(l.status)).sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));

  async function runSummary() {
    setSummarizing(true);
    const res = await fetch("/api/summary", { method: "POST" });
    const data = await res.json();
    setSummary(data.summary ?? "");
    setSummarizing(false);
  }

  if (loading) return <div className="p-8 text-muted-foreground">Loading...</div>;

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Student enquiry pipeline — Northstar Overseas Education</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={runSummary} disabled={summarizing}>{summarizing ? "Summarizing..." : "AI Summary"}</Button>
          <Link href="/intake"><Button>+ New enquiry</Button></Link>
        </div>
      </div>

      {summary && (
        <Card className="p-4">
          <h2 className="font-semibold mb-2">AI Summary</h2>
          <p className="text-sm whitespace-pre-wrap">{summary}</p>
        </Card>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">From</span>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">To</span>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <Select value={country} onChange={(e) => setCountry(e.target.value)} className="md:w-48">
            <option value="">All countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Button variant="ghost" onClick={() => { setDateFrom(""); setDateTo(""); setCountry(""); }}>Reset</Button>
        </div>
      </Card>

      {/* Time saved counter */}
      <Card className="p-4 bg-accent/10 border-accent/30">
        <div className="flex items-center gap-3">
          <div className="text-3xl font-bold text-accent-foreground">{timeSaved}</div>
          <div>
            <div className="font-semibold text-sm">Minutes saved</div>
            <div className="text-xs text-muted-foreground">Estimated manual data-entry time automated (3 min/lead)</div>
          </div>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi label="Total leads" value={filtered.length} />
        <Kpi label="Hot leads" value={filtered.filter((l) => l.priority === "hot").length} accent="text-red-600" />
        <Kpi label="Overdue follow-ups" value={dueFollowUps.length} accent="text-amber-600" />
        <Kpi label="Enrolled" value={filtered.filter((l) => l.status === "enrolled").length} sub={`${filtered.length ? Math.round((filtered.filter((l) => l.status === "enrolled").length / filtered.length) * 100) : 0}% conversion`} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-semibold mb-3">Pipeline by status</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#1e3a8a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold mb-3">Leads by country</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={countryData} dataKey="value" nameKey="name" outerRadius={90} label={(e: any) => e.name}>
                  {countryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Pipeline board (compact) */}
      <Card className="p-4">
        <h2 className="font-semibold mb-3">Pipeline</h2>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {STATUS_ORDER.map((st) => {
            const col = filtered.filter((l) => l.status === st);
            return (
              <div key={st} className="rounded-lg bg-muted/60 p-2 min-h-[100px]">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-xs font-semibold">{STATUS_LABELS[st]}</span>
                  <span className="text-xs text-muted-foreground">{col.length}</span>
                </div>
                <div className="space-y-1">
                  {col.slice(0, 4).map((l) => (
                    <Link key={l.id} href={`/leads/${l.id}`} className="block">
                      <div className="bg-card rounded border p-1.5 hover:shadow-sm">
                        <div className="text-[11px] font-medium truncate">{l.name || "Unnamed"}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{l.countryInterested || "—"} · {l.score}</div>
                      </div>
                    </Link>
                  ))}
                  {col.length > 4 && <div className="text-[10px] text-muted-foreground text-center">+{col.length - 4}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Follow-ups due */}
      <Card className="p-4">
        <h2 className="font-semibold mb-3">Follow-ups due</h2>
        {dueFollowUps.length === 0 && <p className="text-sm text-muted-foreground">No follow-ups due.</p>}
        <div className="divide-y">
          {dueFollowUps.slice(0, 15).map((l) => (
            <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center justify-between py-2 hover:bg-muted/40 -mx-2 px-2 rounded">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{l.name || "Unnamed"}</div>
                <div className="text-xs text-muted-foreground truncate">{SOURCE_LABELS[l.source]} · {l.countryInterested || "—"} · {l.courseInterested || "—"}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge className={PRIORITY_COLORS[l.priority]}>{l.priority}</Badge>
                <span className={`text-xs ${l.followUpDate < today ? "text-red-600 font-medium" : "text-muted-foreground"}`}>{l.followUpDate < today ? "Overdue" : l.followUpDate}</span>
              </div>
            </Link>
          ))}
        </div>
      </Card>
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