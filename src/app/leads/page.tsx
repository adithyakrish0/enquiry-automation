"use client";

import { useEffect, useState } from "react";
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, closestCorners, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { Card, Badge, Button, Input } from "@/components/ui";
import type { Lead } from "@/lib/types";
import { STATUS_LABELS, STATUS_ORDER, PRIORITY_COLORS } from "@/lib/types";

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  async function load() {
    const res = await fetch("/api/leads");
    const data = await res.json();
    setLeads(data.leads ?? []);
  }
  useEffect(() => { load(); }, []);

  const filtered = leads.filter((l) => {
    if (!q) return true;
    const hay = `${l.name} ${l.email} ${l.phone} ${l.countryInterested} ${l.courseInterested} ${l.rawText}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  const byStatus = (s: string) => filtered.filter((l) => l.status === s);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const leadId = String(active.id);
    let newStatus: string | undefined;
    const overId = String(over.id);
    if (overId.startsWith("col-")) newStatus = overId.slice(4);
    else newStatus = leads.find((l) => l.id === overId)?.status;
    if (!newStatus || !STATUS_ORDER.includes(newStatus as any)) return;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.status === newStatus) return;
    setLeads((prev) => prev.map((l) => l.id === leadId ? { ...l, status: newStatus as any } : l));
    await fetch(`/api/leads/${leadId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: newStatus }) });
  };

  const activeLead = leads.find((l) => l.id === activeId);

  return (
    <div className="p-6 md:p-8 space-y-4">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Leads — Kanban</h1>
          <p className="text-sm text-muted-foreground mt-1">Drag cards between columns. {filtered.length} leads.</p>
        </div>
        <div className="flex gap-2">
          <Input placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />
          <Link href="/import"><Button variant="secondary">Import/Export</Button></Link>
          <Link href="/intake"><Button>+ New</Button></Link>
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {STATUS_ORDER.map((st) => (
            <Column key={st} id={st} leads={byStatus(st)} />
          ))}
        </div>
        <DragOverlay>
          {activeLead ? <KanbanCard lead={activeLead} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Column({ id, leads }: { id: string; leads: Lead[] }) {
  const { setNodeRef } = useDroppable({ id: `col-${id}` });
  return (
    <div ref={setNodeRef} id={`col-${id}`} className="rounded-lg bg-muted/60 p-2 min-h-[400px]">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs font-semibold">{STATUS_LABELS[id as keyof typeof STATUS_LABELS]}</span>
        <span className="text-xs text-muted-foreground">{leads.length}</span>
      </div>
      <SortableContext items={leads.map((l) => l.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2 min-h-[50px]">
          {leads.map((l) => <KanbanCard key={l.id} lead={l} />)}
        </div>
      </SortableContext>
    </div>
  );
}

function KanbanCard({ lead }: { lead: Lead }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} className="bg-card rounded-md border p-2 cursor-grab active:cursor-grabbing">
      <Link href={`/leads/${lead.id}`} onClick={(e) => e.stopPropagation()} className="block">
        <div className="text-xs font-medium truncate">{lead.name || "Unnamed"}</div>
        <div className="text-[11px] text-muted-foreground truncate">{lead.countryInterested || "—"} · {lead.courseInterested || "—"}</div>
        <div className="mt-1 flex items-center gap-1">
          <Badge className={PRIORITY_COLORS[lead.priority]}>{lead.priority}</Badge>
          <span className="text-[10px] text-muted-foreground ml-auto">{lead.score}</span>
        </div>
      </Link>
    </div>
  );
}