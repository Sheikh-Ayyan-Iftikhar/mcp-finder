# MCP Discovery

Search, filter and (soon) compare MCP servers, using data from the official MCP Registry.
Next.js App Router, TypeScript, Tailwind, Supabase (PostgreSQL).

> **Status: early.** Landing page, search, filters and registry sync work and are tested.
> Detail pages, comparison, installation assistant, favorites, auth, submissions, GitHub enrichment,
> AI search and the admin area are **not built yet**. See `docs/CHECKLIST.md` for exactly what is verified.

## Principles

- **No fabricated data.** The migrations ship zero MCP records. Everything shown comes from a source.
- **Verified / Inferred / Not available.** Fields are labelled by provenance. Categories are inferred by keyword
  rules and always shown as *Inferred*. Missing data (stars, language, client compatibility) shows *Not available*.
- **Works without AI.** Search is Postgres full-text + trigram. The UI states that results are keyword-based.

## Setup

1. Create a Supabase project.
2. Run `supabase/migrations/0001_core_catalog.sql` then `0002_rls_and_grants.sql` (SQL editor or Supabase CLI).
3. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (server only, never commit) and `CRON_SECRET`.
4. `npm install`
5. Import data: `npm run sync` (add `-- --full` to force a full re-sync).
6. `npm run dev`

On Vercel, `vercel.json` schedules `/api/cron/sync` hourly (Bearer `CRON_SECRET`). Syncs are incremental
(`updated_since`), resumable and time-boxed.

## Scripts

| Command | What it does |
|---|---|
| `npm run verify` | typecheck, lint, unit + integration tests, production build |
| `npm run test:unit` / `test:integration` | Vitest (integration runs real SQL on PGlite) |
| `npm run test:e2e` | Real-browser tests + axe accessibility scans (needs a Chromium, see below) |
| `npm run smoke` | Builds and runs the app against a local PostgREST-style shim, then checks pages |

E2E tests use `@sparticuz/chromium` (a Chromium packaged on npm) so no browser download is needed.
Test fixtures are synthetic, labelled, and live only under `tests/`.

## Architecture notes

- Search, suggestions, filter options and ingestion are SQL functions (`search_mcps`, `suggest_mcps`,
  `filter_options`, `upsert_registry_entry`) so they are testable against a real Postgres engine.
- Public reads use the anon key under Row Level Security. Writes go through the service role (sync job) only.
- Filter state lives in the URL. The result list streams behind `<Suspense key={query}>`.
- The sync never deletes: a failed, empty or invalid response cannot remove or overwrite valid records.

## Known limitations

See "Known limitations" in `docs/CHECKLIST.md`.
