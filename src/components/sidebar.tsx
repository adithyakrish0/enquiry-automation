"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, PlusCircle, Inbox, Settings, BarChart3 } from "lucide-react";
import ThemeToggle from "./theme-toggle";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads (Kanban)", icon: Users },
  { href: "/intake", label: "New enquiry", icon: PlusCircle },
  { href: "/import", label: "CSV import/export", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen">
      <div className="px-5 py-6 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-lg bg-accent text-accent-foreground grid place-items-center font-bold">N</div>
          <div>
            <div className="font-semibold text-sm leading-tight">Northstar</div>
            <div className="text-xs text-sidebar-muted">Overseas Education</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1" aria-label="Main navigation">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                active ? "bg-white/10 text-white" : "text-sidebar-muted hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={16} /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 text-xs text-sidebar-muted border-t border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0"><Inbox size={14} /><span className="truncate">Enquiry Automation</span></div>
        <ThemeToggle className="p-1.5 rounded hover:bg-white/10" />
      </div>
    </aside>
  );
}
