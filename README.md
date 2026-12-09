# Northstar Overseas Education — Student Enquiry Automation

A Next.js app that removes the manual work from a study-abroad consultancy's enquiry desk: **data entry, lead scoring, reply drafting and follow-up chasing.**

Messy enquiries arrive from a web form, WhatsApp or email. AI turns each one into a clean lead record. The app scores it, drafts a reply, and tracks it through a pipeline with follow-up reminders.

---

## What it does

| Spec item | Where it lives |
|---|---|
| Supabase Postgres for all data, no SQLite or in-memory store in the real path | `src/lib/db.ts`, `supabase/migrations/0001_init.sql` |
| Gemini extraction with JSON validated by Zod | `src/lib/ai.ts`, `src/lib/validation.ts` |
| Score, priority and follow-up date computed in code, not by the AI | `src/lib/scoring.ts` |
| Kanban board with drag and drop | `src/app/leads/page.tsx` (`@dnd-kit`) |
| Dashboard charts with live filters | `src/app/page.tsx` (recharts) |
| CSV import with cleaning report, plus CSV export | `src/lib/csv.ts`, `src/app/api/import`, `src/app/api/export` |
| AI summary on aggregated stats only | `src/app/api/summary/route.ts` |
| Settings page | `src/app/settings/page.tsx` |
| Time-saved counter (3 min per lead) | `src/app/page.tsx` |
| 150 believable demo leads | `src/lib/seedDemo.ts` |
| Per-browser session scoping | `src/proxy.ts`, `src/lib/session.ts` |
| Protected demo data (read-only) | `src/lib/db.ts` |
| 24-hour cleanup of expired sessions | `supabase/migrations/0001_init.sql` -> `cleanup_expired_sessions()` |
| Rate limits on every route | `src/lib/rateLimit.ts` |
| Friendly errors that stay on screen | `src/components/ui.tsx` (`Alert`), `src/app/error.tsx` |
| Prompt-injection defence on pasted text | `src/lib/validation.ts` |
| Zero-setup first visit | `src/lib/db.ts` memory mode + auto seed |

### Two behaviours worth knowing

**The AI never makes up a number.** Gemini returns facts and a drafted reply only. `score`, `priority` and `followUpDate` are computed in `src/lib/scoring.ts` from the extracted facts, so the same lead always gets the same score.

**The AI never makes up a lead.** There is no heuristic fallback. If Gemini is missing, slow or failing, the intake route returns `503` or `502` with a plain message and creates nothing. The user sees an honest error, not a fake result.

### Scoring rubric

Presence signals add up to 74 points; buying signals add up to 26 points.

| Signal | Points |
|---|---|
| Name, email, phone | 6 each |
| Country, course | 8 each |
| Intake | 7 |
| Budget | 8 |
| English test + score | 6 + 5 |
| Education level, GPA | 6 + 6 |
| Buying signals (intake close, score ready, budget given, contact complete) | up to 26 |

Priority: **Hot ≥ 80**, **Warm ≥ 50**, else **Cold**. Follow-up date is set from priority and intake date.

---

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in real keys
npm run dev
```

Open http://localhost:3000.

Without real keys the app still starts and shows the full UI with 150 demo leads. AI extraction then returns an honest `503` and the Settings page marks the storage and AI state. This is a demo mode, not the real path.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes, for persistence | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes, for persistence | Service-role key, server only |
| `GEMINI_API_KEY` | yes, for extraction | Gemini key, server only |
| `GEMINI_MODEL` | no | Defaults to `gemini-2.5-flash` |

Placeholder values such as `your-project`, `changeme` or `xxx` are rejected as not configured, so a half-filled file cannot silently break the app.

### Supabase setup

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor. It creates the tables, constraints, the demo session row, the expiry cleanup function and RLS lockdown.
3. Put the project URL and the service-role key in `.env.local` and restart.

The service-role key is used only on the server. The browser never gets it.

---

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest: scoring, validation, normalise, follow-up, CSV
npm run build       # production build
npm run eval        # Gemini extraction eval (needs a real key)
```

### Extraction eval — not measured here

The eval runs the real Gemini extraction over a fixed set of messy enquiries and prints per-field accuracy plus the overall number.

**This repository has no measured number.** The `.env.local` used during the audit held placeholder credentials, so no real Gemini call was possible and the eval was skipped on purpose. Do not quote an accuracy figure until you run it yourself:

```bash
# with a real GEMINI_API_KEY in .env.local
npm run eval
```

The target in the spec was ≥ 90% overall field accuracy. That target is not confirmed.

### HTTP flow checks

`scripts/verify-flows.mjs` drives a running server with two separate cookie jars. It covers session bootstrapping, demo seeding, two-session isolation, demo read-only protection, honest AI failure (and that no lead is created), CSV import report, export BOM and header, cross-origin blocking, rate limiting and session clearing.

```bash
npm run dev
node scripts/verify-flows.mjs http://127.0.0.1:3000
```

The script passes against both storage modes. Against real Supabase it proves the real path.

---

## Rate limits

| Route | Limit |
|---|---|
| `POST /api/leads` | 10 / minute |
| `PATCH`, `DELETE /api/leads/[id]` | 30 / minute |
| `POST /api/summary` | 5 / minute |
| `POST /api/import` | 5 / minute |
| `GET /api/export` | 10 / minute |
| `POST /api/seed` | 3 / minute |

Limits are per session in process memory. On a multi-instance deploy use a shared store instead.

---

## Security notes

- Zod schemas are `.strict()`, so unknown fields are rejected.
- Mutations require a same-origin `Origin` header.
- Session ids are UUID-validated before they reach a query, which blocks filter injection.
- CSV export guards against formula injection and writes a UTF-8 BOM for Excel. Import caps files at 500 rows / 2 MB.
- Prompt-injection patterns are stripped from pasted enquiry text before it reaches Gemini.
- RLS is on and public access is revoked. Only the server's service-role client reads and writes.

---

## Project structure

```
src/
  app/
    page.tsx                  Dashboard: KPIs, 3 charts, live filters, follow-ups, time saved
    intake/page.tsx           Paste an enquiry or use the structured form
    leads/page.tsx            Kanban board and table view
    leads/[id]/page.tsx       Lead detail: score breakdown, reply draft, timeline
    import/page.tsx           CSV import with cleaning report, CSV export
    settings/page.tsx         Preferences, theme, session details, clear/rebuild
    error.tsx, not-found.tsx
    api/
      leads/route.ts          list + create (AI extraction)
      leads/[id]/route.ts     get / update / delete
      summary/route.ts        AI summary on aggregate counts
      import/route.ts         CSV import
      export/route.ts         CSV export
      seed/route.ts           demo seed / rebuild
      session/route.ts        session info + clear
  lib/
    ai.ts                     Gemini extraction and summary, honest AiError
    scoring.ts                score / priority / follow-up rubric
    db.ts                     Supabase-first data layer, memory demo fallback
    csv.ts                    cleaning, header aliasing, dedupe, export builder
    validation.ts             Zod schemas, injection scrubbing
    normalize.ts              text and field normalisation
    session.ts                anonymous session helpers
    rateLimit.ts              in-memory limiter
    supabase.ts               server client + placeholder detection
    seedDemo.ts               150 demo leads
    prefs.ts, client.ts, http.ts, types.ts
  proxy.ts                    Next 16 proxy: session cookie + header
  components/                 ui, sidebar, mobile-nav, theme-toggle
supabase/migrations/0001_init.sql
tests/                        eval, scoring, validation, normalise, csv, follow-up
scripts/verify-flows.mjs      HTTP end-to-end checks
```

---

## Known limits

- **Real Supabase and real Gemini were not exercised during the audit.** The audit environment had placeholder credentials. Every flow was verified against the memory demo mode and the honest-failure path, and the code paths for both services are complete, but the live connection, the migration and the eval number are unconfirmed.
- Data in memory mode is lost on server restart. It exists so a first visit works with no setup.
- Rate limits are per process. A serverless deploy needs a shared store.
- Cleanup runs through `cleanup_expired_sessions()`. Schedule it with `pg_cron`, or call it from your host's cron.

## Portfolio note

The app shows one complete automation loop: messy free text becomes a structured, scored, reply-ready lead, then moves through a pipeline with follow-ups attached. That is the daily workflow of an overseas-education consultancy, rebuilt as software.
