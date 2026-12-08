"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, PlusCircle, Inbox, Settings, Moon, Sun, BarChart3 } from "lucide-react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads (Kanban)", icon: Users },
  { href: "/intake", label: "New enquiry", icon: PlusCircle },
  { href: "/import", label: "CSV import/export", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem("theme");
    const isDark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 py-6 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-lg bg-accent text-accent-foreground grid place-items-center font-bold">N</div>
          <div>
            <div className="font-semibold text-sm leading-tight">Northstar</div>
            <div className="text-xs text-sidebar-muted">Overseas Education</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link key={href} href={href} className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${active ? "bg-white/10 text-white" : "text-sidebar-muted hover:bg-white/5 hover:text-white"}`}>
              <Icon size={16} /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 text-xs text-sidebar-muted border-t border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2"><Inbox size={14} /><span>Enquiry Automation</span></div>
        <button onClick={toggle} className="p-1.5 rounded hover:bg-white/10" aria-label="Toggle theme">
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </aside>
  );
}