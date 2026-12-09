"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LayoutDashboard, Users, PlusCircle, BarChart3, Settings } from "lucide-react";
import ThemeToggle from "./theme-toggle";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/intake", label: "New enquiry", icon: PlusCircle },
  { href: "/import", label: "Import/Export", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="md:hidden sticky top-0 z-30">
      <header className="flex items-center justify-between bg-sidebar text-sidebar-foreground px-4 py-3">
        <span className="font-semibold">Northstar</span>
        <div className="flex items-center gap-2">
          <ThemeToggle className="p-2 rounded hover:bg-white/10" />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="p-2 rounded hover:bg-white/10"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>
      {open && (
        <nav id="mobile-nav" className="bg-sidebar text-sidebar-foreground p-3 space-y-1 shadow-lg" aria-label="Mobile navigation">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm ${active ? "bg-white/10 text-white" : "text-sidebar-muted hover:bg-white/5"}`}
              >
                <Icon size={16} /> {label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
