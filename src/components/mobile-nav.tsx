"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LayoutDashboard, Users, PlusCircle, BarChart3, Settings, Moon, Sun } from "lucide-react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/intake", label: "New enquiry", icon: PlusCircle },
  { href: "/import", label: "Import/Export", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function MobileNav() {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const pathname = usePathname();
  return (
    <div className="md:hidden">
      <header className="flex items-center justify-between bg-sidebar text-sidebar-foreground px-4 py-3">
        <span className="font-semibold">Northstar</span>
        <div className="flex items-center gap-2">
          <button onClick={() => { const n = !dark; setDark(n); document.documentElement.classList.toggle("dark", n); localStorage.setItem("theme", n ? "dark" : "light"); }} className="p-1.5 rounded hover:bg-white/10"><Moon size={16} /></button>
          <button onClick={() => setOpen(!open)} className="p-1.5 rounded hover:bg-white/10">{open ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </header>
      {open && (
        <nav className="bg-sidebar text-sidebar-foreground p-3 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm ${pathname === href ? "bg-white/10 text-white" : "text-sidebar-muted"}`}>
              <Icon size={16} /> {label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}