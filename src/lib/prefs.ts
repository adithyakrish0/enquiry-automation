import type { LeadSource } from "./types";

export const PREFS_KEY = "ns_prefs";

export interface Prefs {
  counsellorName: string;
  defaultSource: LeadSource;
}

const DEFAULTS: Prefs = { counsellorName: "", defaultSource: "whatsapp" };

export function loadPrefs(): Prefs {
  if (typeof window === "undefined") return { ...DEFAULTS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      counsellorName: typeof parsed.counsellorName === "string" ? parsed.counsellorName.slice(0, 80) : "",
      defaultSource: (parsed.defaultSource ?? DEFAULTS.defaultSource) as LeadSource,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(prefs: Prefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore unavailable storage */
  }
}
