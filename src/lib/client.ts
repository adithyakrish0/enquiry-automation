export interface ApiFailure extends Error {
  status?: number;
  code?: string;
  retryAfter?: number;
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string; retryAfter?: number }) | null;
  if (!res.ok) {
    const failure = new Error(data?.error || `Request failed (${res.status}). Please try again.`) as ApiFailure;
    failure.status = res.status;
    failure.code = data?.code;
    failure.retryAfter = data?.retryAfter;
    throw failure;
  }
  return data as T;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}
