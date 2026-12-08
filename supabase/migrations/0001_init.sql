-- Northstar Overseas Education — Student Enquiry Automation
-- Run this in your Supabase SQL editor (or via supabase db push).

create extension if not exists "pgcrypto";

create table if not exists sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references sessions(id) on delete cascade,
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
  score int not null default 0,
  priority text not null default 'warm',
  status text not null default 'new',
  drafted_reply text not null default '',
  follow_up_date date,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  session_id text not null,
  type text not null,
  text text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_session on leads(session_id);
create index if not exists idx_leads_status on leads(status);
create index if not exists idx_leads_created on leads(created_at);
create index if not exists idx_activities_lead on activities(lead_id);

-- RLS
alter table sessions enable row level security;
alter table leads enable row level security;
alter table activities enable row level security;

-- Only service role (server) can access; anon/authenticated denied by default.
create policy "service_role_sessions" on sessions for all to service_role using (true) with check (true);
create policy "service_role_leads" on leads for all to service_role using (true) with check (true);
create policy "service_role_activities" on activities for all to service_role using (true) with check (true);

-- updated_at trigger
create or replace function touch_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

drop trigger if exists leads_touch on leads;
create trigger leads_touch before update on leads for each row execute function touch_updated_at();