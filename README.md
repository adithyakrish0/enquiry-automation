# Northstar Overseas Education — Student Enquiry Automation

A production-quality web app that automates the manual work a study-abroad consultancy does with student enquiries: **data entry, lead scoring, reply drafting, and follow-up chasing.**

Messy enquiries arrive from a web form, WhatsApp, or email. AI turns each into a clean lead record, scores it, drafts a reply, and tracks it through a pipeline with follow-up reminders.

## Features

- **Multi-channel intake** — paste raw WhatsApp/email/phone notes, or use a structured web form.
- **AI extraction** — name, contact, destination country, course, intake, budget, English test & score, education, GPA (Gemini + Zod validation; clearly-labelled heuristic fallback if Gemini is unavailable).
- **Lead scoring** — 0–100 score with Hot / Warm / Cold priority.
- **Auto-drafted reply** — editable email reply ready to send.
- **Kanban pipeline board** — New → Contacted → Qualified → Applied → Enrolled → Lost with drag-and-drop.
- **Dashboard charts** — pipeline by status and leads by country, with date + country filters.
- **Follow-up reminders** — due/overdue highlighting on the dashboard.
- **Activity timeline** — every status change, note and reply logged per lead.
- **CSV import** with a cleaning report; **CSV export** of all leads.
- **AI Summary** button (aggregated stats only, no personal data).
- **Settings page** + **time-saved** counter (3 min/lead automated).
- **150 realistic demo leads** with believable conversion rates (~7% enrolled).
- **Per-browser anonymous session scoping** via middleware; demo leads are read-only; sessions expire after 24h.
- **Rate limiting** on all API routes with friendly persistent errors; Zod on all inputs; prompt-injection defense on pasted text.
- **Dark / light** theme and mobile-responsive layout.

## Tech stack

- Next.js 16 (App Router, TypeScript)
- Tailwind CSS v4
- Supabase Postgres (service-role client, server-side) — schema in `supabase/migrations/0001_init.sql` with RLS on
- Gemini API (`@google/generative-ai`) with structured JSON validated by Zod
- recharts, @dnd-kit, Zod, Vitest

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Supabase + Gemini keys (optional for demo)
npm run dev
```

Open http://localhost:3000. With placeholder credentials the app runs in an in-memory demo mode and auto-seeds 150 demo leads.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes (for persistence) | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (for persistence) | Supabase service-role key (server only) |
| `GEMINI_API_KEY` | optional | Gemini API key (server only). Without it, a clearly-labelled heuristic fallback is used. |

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor.
3. Put the URL and service-role key in `.env.local`.

## Tests

```bash
npm test          # vitest (scoring, validation, follow-up, 10-message extraction eval)
npm run build     # typecheck + production build
```

The extraction eval prints an accuracy table (target ≥ 90%).

## Project structure

```
src/
  app/
    page.tsx                 # Dashboard (charts, filters, AI summary, time saved)
    intake/page.tsx          # New enquiry
    leads/page.tsx           # Kanban board (drag-and-drop)
    leads/[id]/page.tsx      # Lead detail
    import/page.tsx          # CSV import/export
    settings/page.tsx        # Settings
    api/leads/route.ts       # list + create (AI processing)
    api/leads/[id]/route.ts  # get / update / delete
    api/stats/route.ts       # dashboard stats
    api/summary/route.ts     # AI summary (aggregated only)
    api/import/route.ts      # CSV import
    api/export/route.ts      # CSV export
    api/seed/route.ts        # demo seed
  lib/
    types.ts
    db.ts                    # Supabase data layer (+ in-memory fallback for dev)
    ai.ts                    # Gemini + Zod extraction, heuristic fallback
    scoring.ts               # score / priority / follow-up logic
    validation.ts            # Zod schemas + prompt-injection sanitization
    rateLimit.ts             # in-memory rate limiter
    session.ts               # anonymous session helpers
    seedDemo.ts              # 150 demo leads
    supabase.ts              # Supabase client
  middleware.ts              # session cookie
  components/
    sidebar.tsx, mobile-nav.tsx, ui.tsx
supabase/migrations/0001_init.sql
tests/
  scoring.test.ts, validation.test.ts, followup.test.ts, eval.test.ts
```

## Portfolio note

This app demonstrates replacing manual data entry and follow-up chasing with automation: messy free-text enquiries become structured, scored, reply-ready leads tracked through a pipeline — the exact workflow an overseas-education consultancy runs daily.