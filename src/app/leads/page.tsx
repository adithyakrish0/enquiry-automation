"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, LayoutGrid, Lock, Table2 } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Select, Spinner, Td, Th } from "@/components/ui";
import type { Lead, LeadStatus } from "@/lib/types";
import { PRIORITY_COLORS, SOURCE_LABELS, STATUS_BADGE, STATUS_LABELS, STATUS_ORDER } from "@/lib/types";
import { apiJson, formatDate } from "@/lib/client";

type SortKey = "createdAt" | "score" | "name" | "followUpDate";
type View = "kanban" | "table";

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | LeadStatus>("");
  const [view, setView] = useState<View>("kanban");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "createdAt", dir: "desc" });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiJson<{ leads: Lead[] }>("/api/leads");
      setLeads(data.leads ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load leads.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter && lead.status !== statusFilter) return false;
      if (!needle) return true;
      return [lead.name, lead.email, lead.phone, lead.countryInterested, lead.courseInterested, lead.intake, lead.rawText]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [leads, query, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const direction = sort.dir === "asc" ? 1 : -1;
      if (sort.key === "score") return (a.score - b.score) * direction;
      if (sort.key === "name") return a.name.localeCompare(b.name) * direction;
      if (sort.key === "followUpDate") return a.followUpDate.localeCompare(b.followUpDate) * direction;
      return a.createdAt.localeCompare(b.createdAt) * direction;
    });
    return copy;
  }, [filtered, sort]);

  const byStatus = (status: LeadStatus) => filtered.filter((lead) => lead.status === status);
  const activeLead = leads.find((lead) => lead.id === activeId) ?? null;

  async function moveLead(lead: Lead, status: LeadStatus) {
    if (lead.status === status) return;
    if (lead.isDemo) {
      setError("Demo leads are read-only. Create your own enquiry to track a lead through the pipeline.");
      return;
    }
    const previous = lead.status;
    setLeads((current) => current.map((item) => (item.id === lead.id ? { ...item, status } : item)));
    try {
      await apiJson(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setNotice(`${lead.name || "Lead"} moved to ${STATUS_LABELS[status]}.`);
    } catch (err) {
      setLeads((current) => current.map((item) => (item.id === lead.id ? { ...item, status: previous } : item)));
      setError(err instanceof Error ? err.message : "The status change could not be saved.");
    }
  }

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  async function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const lead = leads.find((item) => item.id === String(active.id));
    if (!lead) return;
    const overId = String(over.id);
    const status = overId.startsWith("col-") ? (overId.slice(4) as LeadStatus) : leads.find((item) => item.id === overId)?.status;
    if (!status || !STATUS_ORDER.includes(status)) return;
    await moveLead(lead, status);
  }

  function toggleSort(key: SortKey) {
    setSort((current) => ({ key, dir: current.key === key && current.dir === "asc" ? "desc" : "asc" }));
  }

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Leads</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {filtered.length} of {leads.length} leads · drag cards between columns or switch to the sortable table.
            </p>
          </div>
          <Link href="/intake"><Button>+ New</Button></Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Search name, email, country…" value={query} onChange={(event) => setQuery(event.target.value)} className="w-full sm:w-72" aria-label="Search leads" />
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "" | LeadStatus)} className="w-full sm:w-44" aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUS_ORDER.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
          </Select>
          <div className="flex rounded-md border overflow-hidden" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setView("kanban")}
              aria-pressed={view === "kanban"}
              className={`px-3 py-2 text-sm inline-flex items-center gap-1.5 ${view === "kanban" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
            >
              <LayoutGrid size={14} /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              aria-pressed={view === "table"}
              className={`px-3 py-2 text-sm inline-flex items-center gap-1.5 ${view === "table" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
            >
              <Table2 size={14} /> Table
            </button>
          </div>
        </div>
      </div>

      {error && <Alert variant="error" title="Action not saved" role="alert" onDismiss={() => setError("")}>{error}</Alert>}
      {notice && <Alert variant="success" onDismiss={() => setNotice("")}>{notice}</Alert>}

      {loading ? (
        <Card className="p-8"><Spinner label="Loading leads…" /></Card>
      ) : leads.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="text-sm text-muted-foreground">No leads yet. Add an enquiry or import a CSV to get started.</p>
          <div className="flex justify-center gap-2">
            <Link href="/intake"><Button>New enquiry</Button></Link>
            <Link href="/import"><Button variant="secondary">Import CSV</Button></Link>
          </div>
        </Card>
      ) : view === "kanban" ? (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd}>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {STATUS_ORDER.map((status) => (
              <Column key={status} id={status} leads={byStatus(status)} onMove={moveLead} />
            ))}
          </div>
          <DragOverlay>{activeLead ? <KanbanCard lead={activeLead} overlay /> : null}</DragOverlay>
        </DndContext>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <caption className="sr-only">All leads with score, priority and pipeline status</caption>
              <thead className="bg-muted/60 border-b">
                <tr>
                  <SortableTh label="Lead" active={sort.key === "name"} dir={sort.dir} onClick={() => toggleSort("name")} />
                  <Th>Contact</Th>
                  <Th>Country</Th>
                  <Th>Course</Th>
                  <SortableTh label="Score" active={sort.key === "score"} dir={sort.dir} onClick={() => toggleSort("score")} />
                  <Th>Priority</Th>
                  <Th>Status</Th>
                  <SortableTh label="Follow-up" active={sort.key === "followUpDate"} dir={sort.dir} onClick={() => toggleSort("followUpDate")} />
                  <Th>Source</Th>
                  <SortableTh label="Created" active={sort.key === "createdAt"} dir={sort.dir} onClick={() => toggleSort("createdAt")} />
                </tr>
              </thead>
              <tbody className="divide-y">
                {sorted.map((lead) => (
                  <tr key={lead.id} className="hover:bg-muted/40">
                    <Td>
                      <Link href={`/leads/${lead.id}`} className="font-medium hover:underline">{lead.name || "Unnamed lead"}</Link>
                      {lead.isDemo && (
                        <Badge className="ml-2 bg-muted text-muted-foreground"><Lock size={10} className="mr-1" /> demo</Badge>
                      )}
                    </Td>
                    <Td className="text-muted-foreground">
                      <div className="truncate max-w-[170px]">{lead.email || "—"}</div>
                      <div className="text-xs whitespace-nowrap">{lead.phone || ""}</div>
                    </Td>
                    <Td className="whitespace-nowrap">{lead.countryInterested || "—"}</Td>
                    <Td className="max-w-[160px] truncate">{lead.courseInterested || "—"}</Td>
                    <Td className="font-semibold">{lead.score}</Td>
                    <Td><Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority}</Badge></Td>
                    <Td><Badge className={STATUS_BADGE[lead.status]}>{STATUS_LABELS[lead.status]}</Badge></Td>
                    <Td className={`whitespace-nowrap ${lead.followUpDate && lead.followUpDate < new Date().toISOString().slice(0, 10) && !["enrolled", "lost"].includes(lead.status) ? "text-red-600 dark:text-red-400 font-medium" : ""}`}>
                      {formatDate(lead.followUpDate)}
                    </Td>
                    <Td className="text-muted-foreground whitespace-nowrap">{SOURCE_LABELS[lead.source]}</Td>
                    <Td className="text-muted-foreground whitespace-nowrap">{formatDate(lead.createdAt)}</Td>
                  </tr>
                ))}
                {sorted.length === 0 && (
                  <tr><Td colSpan={10} className="py-8 text-center text-muted-foreground">No leads match this search.</Td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 text-xs text-muted-foreground border-t">{sorted.length} rows · column headers sort ascending/descending</div>
        </Card>
      )}
    </div>
  );
}

function Column({ id, leads, onMove }: { id: LeadStatus; leads: Lead[]; onMove: (lead: Lead, status: LeadStatus) => Promise<void> }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col-${id}` });
  return (
    <div ref={setNodeRef} className={`min-w-0 rounded-lg bg-muted/60 p-2 min-h-[380px] ${isOver ? "ring-2 ring-primary/60" : ""}`}>
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs font-semibold">{STATUS_LABELS[id]}</span>
        <span className="text-xs text-muted-foreground">{leads.length}</span>
      </div>
      <SortableContext items={leads.map((lead) => lead.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2 min-h-[40px]">
          {leads.map((lead) => <KanbanCard key={lead.id} lead={lead} />)}
        </div>
      </SortableContext>
      {leads.length === 0 && <p className="text-[11px] text-muted-foreground text-center py-4">Drop a card here</p>}
      <div className="sr-only">
        {leads.map((lead) => (
          <span key={lead.id}>
            <button onClick={() => void onMove(lead, id)}>Move {lead.name} to {STATUS_LABELS[id]}</button>
          </span>
        ))}
      </div>
    </div>
  );
}

function KanbanCard({ lead, overlay = false }: { lead: Lead; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id, disabled: lead.isDemo });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`bg-card rounded-md border p-2 ${lead.isDemo ? "cursor-default" : "cursor-grab active:cursor-grabbing"} ${overlay ? "shadow-lg" : "hover:shadow-sm"}`}
      aria-label={lead.isDemo ? `${lead.name} (demo, read-only)` : `Drag ${lead.name}`}
    >
      <div className="flex items-start gap-1">
        <Link href={`/leads/${lead.id}`} onClick={(event) => event.stopPropagation()} className="block min-w-0 flex-1">
          <div className="text-xs font-medium truncate">{lead.name || "Unnamed"}</div>
          <div className="text-[11px] text-muted-foreground truncate">{lead.countryInterested || "—"} · {lead.courseInterested || "—"}</div>
        </Link>
        {lead.isDemo && <Lock size={11} className="text-muted-foreground shrink-0 mt-0.5" />}
      </div>
      <div className="mt-1 flex items-center gap-1">
        <Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority}</Badge>
        <span className="text-[10px] text-muted-foreground ml-auto">{lead.score}</span>
      </div>
    </div>
  );
}

function SortableTh({ label, active, dir, onClick }: { label: string; active: boolean; dir: "asc" | "desc"; onClick: () => void }) {
  return (
    <Th aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground">
        {label}
        {active ? (dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : null}
      </button>
    </Th>
  );
}
