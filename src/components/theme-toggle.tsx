"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const EVENT = "ns-theme";

function preferred(): boolean {
  if (typeof window === "undefined") return false;
  const stored = window.localStorage.getItem("theme");
  if (stored === "dark") return true;
  if (stored === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    window.localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    /* storage can be unavailable in private modes */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: dark }));
}

export default function ThemeToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const initial = preferred();
    setDark(initial);
    document.documentElement.classList.toggle("dark", initial);
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      if (typeof detail === "boolean") setDark(detail);
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  return (
    <button
      type="button"
      onClick={() => apply(!dark)}
      className={className}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      title={dark ? "Light theme" : "Dark theme"}
    >
      {dark ? <Sun size={16} /> : <Moon size={16} />}
      {showLabel && <span>{dark ? "Light" : "Dark"}</span>}
    </button>
  );
}
