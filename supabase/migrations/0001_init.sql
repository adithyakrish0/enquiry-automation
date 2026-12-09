-- Northstar Overseas Education — Student Enquiry Automation
-- Run this in the Supabase SQL editor (Dashboard → SQL → New query), or `supabase db push`.
-- Safe to re-run: every statement is idempotent.

create extension if not exists "pgcrypto";

/* ------------------------------------------------------------------ */
/* Tables                                                             */
/* ------------------------------------------------------------------ */

create table if not exists public.sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.sessions(id) on delete cascade,
  source text not null default 'web_form',
  raw_text text not null default '',
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  country_interested text not null default '',
  course_interested text not null default '',
  intake text not null default '',
  budget text not null default '',
  english_test text not null default '',
  english_score text not null default '',
  education_level text not null default '',
  gpa text not null default '',
  notes text not null default '',
  score integer not null default 0,
  priority text not null default 'warm',
  status text not null default 'new',
  drafted_reply text not null default '',
  follow_up_date date,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  session_id text not null references public.sessions(id) on delete cascade,
  type text not null,
  text text not null,
  created_at timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* Constraints (added separately so re-runs are safe)                 */
/* ------------------------------------------------------------------ */

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'leads_score_range') then
    alter table public.leads add constraint leads_score_range check (score between 0 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_priority_valid') then
    alter table public.leads add constraint leads_priority_valid check (priority in ('hot', 'warm', 'cold'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_status_valid') then
    alter table public.leads add constraint leads_status_valid check (status in ('new', 'contacted', 'qualified', 'applied', 'enrolled', 'lost'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_source_valid') then
    alter table public.leads add constraint leads_source_valid check (source in ('web_form', 'whatsapp', 'email', 'phone', 'walk_in'));
  end if;
end $$;

/* ------------------------------------------------------------------ */
/* Indexes                                                            */
/* ------------------------------------------------------------------ */

create index if not exists idx_leads_session on public.leads(session_id);
create index if not exists idx_leads_status on public.leads(status);
create index if not exists idx_leads_created on public.leads(created_at desc);
create index if not exists idx_leads_demo on public.leads(is_demo) where is_demo;
create index if not exists idx_activities_lead on public.activities(lead_id, created_at desc);
create index if not exists idx_sessions_expiry on public.sessions(expires_at);

/* ------------------------------------------------------------------ */
/* updated_at trigger                                                 */
/* ------------------------------------------------------------------ */

create or replace function public.touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before update on public.leads for each row execute function public.touch_updated_at();

/* ------------------------------------------------------------------ */
/* Demo data session (must exist before demo leads are seeded)        */
/* ------------------------------------------------------------------ */

insert into public.sessions (id, expires_at)
values ('demo', 'infinity')
on conflict (id) do nothing;

/* ------------------------------------------------------------------ */
/* 24h cleanup                                                        */
/* ------------------------------------------------------------------ */

-- Deletes sessions past their TTL; leads and activities cascade.
create or replace function public.cleanup_expired_sessions() returns integer as $$
declare
  deleted integer;
begin
  delete from public.sessions where expires_at < now();
  get diagnostics deleted = row_count;
  return deleted;
end;
$$ language plpgsql security definer set search_path = public;

comment on function public.cleanup_expired_sessions() is
  'Deletes sessions older than 24h. Call from a cron job: select public.cleanup_expired_sessions();';

/* ------------------------------------------------------------------ */
/* RLS: the app talks to Postgres only with the service-role key      */
/* ------------------------------------------------------------------ */

alter table public.sessions enable row level security;
alter table public.leads enable row level security;
alter table public.activities enable row level security;

-- No policies are created on purpose: anon/authenticated get nothing, while the
-- service-role key (server only) bypasses RLS. Revoke table privileges too.
revoke all on public.sessions from anon, authenticated;
revoke all on public.leads from anon, authenticated;
revoke all on public.activities from anon, authenticated;

-- Re-runs of this file are safe; the policies below are removed because the
-- service role never needs (or is governed by) RLS policies.
drop policy if exists "service_role_sessions" on public.sessions;
drop policy if exists "service_role_leads" on public.leads;
drop policy if exists "service_role_activities" on public.activities;
