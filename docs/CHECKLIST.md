# Development and Production-Readiness Checklist

Rule: a box is checked **only** if it was implemented and verified, and the evidence is stated.
`[ ]` means not done or not fully verified; the note says which. Production is blocked while any
"Production Readiness Gates" item is unchecked.

Last verified: 2026-12-04 (sandbox, Node 22). Test fixtures are synthetic and live only in `tests/`.

## Phase status (approved sequence)

| Phase | Status |
|---|---|
| 1. Repository inspection | Done: no existing repository; greenfield build |
| 2. Design-system setup | Done and verified (tokens, fonts, base components, layout shell) |
| 3. Landing page | Done and verified (see gaps below) |
| 4. Search experience | Done and verified (see gaps below) |
| 5+. Detail, compare, install assistant, favorites, auth, submissions, GitHub enrichment, AI layer, security analysis, admin | **Not started** |

## Verification evidence

| Check | Result | Command |
|---|---|---|
| Typecheck | pass | `npm run typecheck` |
| Lint | pass, 0 warnings | `npm run lint` |
| Unit + integration tests | **86 / 86 pass** (8 files) | `npm test` |
| Production build | pass | `npm run build` |
| Smoke checks (real app + real SQL via local shim) | **24 / 24 pass** | `npm run smoke` |
| Browser e2e + axe | **20 / 20 pass**, run twice consecutively | `npm run test:e2e` |
| Filter navigation reliability | 60 / 60 (30 checkbox, 30 select) on final code | ad-hoc browser script |

### Bugs found by these tests and fixed
- `filter_options` had an ambiguous column reference (caught when the migration was applied).
- Natural-language queries returned nothing because every word had to match; keyword search now matches any
  significant term and ranks all-term matches first.
- Sync high-water mark had inconsistent timestamp formats.
- Search box pointed `aria-controls` at a list that was not in the DOM (axe: critical).
- Filters intermittently stalled (about 12 to 30 percent of changes in the browser). Root cause: `loading.tsx`
  does not suspend for query-only navigations. Fixed with a `<Suspense key={query}>` around the result list only.
- Filter controls snapped back until the server responded, and the mobile sheet closed on every selection.
  Fixed with optimistic local state and by keeping filters outside the Suspense boundary.
- Filter changes now create history entries so Back undoes them.

## Production Readiness Gates

### Sync and data integrity
- [ ] Incremental sync verified against each enabled source. *Verified against a fake registry and real SQL (PGlite); the live Registry has never been called from here (network blocked). Adapter follows the official docs (`/v0.1/servers`, `limit`, `cursor`, `updated_since`).*
- [x] Retry/backoff verified for 429 and 5xx; permanent failures logged without aborting the run. *Unit tests on the client (mocked fetch) and sync tests.*
- [ ] Cross-source deduplication verified. *Rules (canonical repo URL + subfolder, registry name) are implemented and tested, and a monorepo case is covered, but only one source exists; no second source has been integrated.*
- [ ] Failed sync leaves last valid records intact (verified: yes, `tests/integration/sync.test.ts`); "last updated" shown in UI (not built); failure visible in `/admin/sync` (admin not built).
- [x] No fabricated records in production data. *Migration ships zero MCP rows (tested); fixtures exist only under `tests/` and are not imported by `src/`.*

### Security analysis
- [ ] Not built. None of the items (disclaimer, evidence and timestamps, never executing servers) can be checked yet.

### Automated tests
- [x] Unit: search params, ranking (weights, ties, sorts, unknown data), normalization, URL canonicalization / dedup rules, formatting, rate limiter.
- [ ] Unit: install config generators. *Not built.*
- [x] Integration: Registry client (success, pagination, query building, 5xx then success, 429 + Retry-After, network error and timeout, permanent 4xx, malformed JSON, schema drift, empty page). *Uses an injected `fetch`, not a live server.*
- [ ] Integration: GitHub adapter. *Not built.*
- [x] Integration: sync pipeline (incremental window, idempotency, outage preservation, empty response, resume cursor, invalid entries, DB failure on one entry, non-latest/deleted handling, time budget) and SQL search/filter/sort/pagination.
- [ ] Integration: RLS on a real Supabase project. *Verified on PGlite with stand-in `anon`/`authenticated`/`service_role` roles: anon can read but not write or call the ingestion function; sync tables hidden.*
- [x] E2E (real Chromium via `@sparticuz/chromium`): search box suggestions, Enter vs suggestion, Ctrl+K, example prompts, filters, sort, "include unknown", URL restore and Back, pagination, mobile sheet, no horizontal overflow, 44px targets, skip link, keyboard-only search.
- [ ] E2E: comparison, favorites, installation configuration. *Features not built.*
- [ ] E2E on additional mobile viewports and browsers. *Only 375px and 1280px, Chromium only.*
- [x] Keyword-only operation: the whole app runs with no AI provider.
- [ ] AI provider failure tests (401/429/5xx/timeout/malformed output) and hallucination test. *No AI layer exists yet.*
- [ ] axe scans on detail and compare pages. *Pages not built.* Passed: `/`, `/search`, `/search?q=...`, filtered-empty, no-results.

### Release hygiene
- [x] `typecheck`, `lint`, `build` pass; tests pass.
- [x] `.env.example` lists every variable the code reads; service-role key is server-only (smoke check confirms it is absent from rendered HTML).
- [ ] No secrets in git history. *No commits exist yet; check before first push.*
- [ ] README documents known source limitations. *README and the list below exist; confirm after live-registry verification.*

## Page gates

### Landing page
- [x] Works with real data, "Catalog is syncing" when empty, "Database not configured" when no database. All three states verified.
- [x] Responsive (375 and 1280), skip link, axe clean, no dead buttons.
- [ ] Spec items deferred because nothing real backs them yet: "Featured MCPs" (no popularity signal until GitHub enrichment), "Submit an MCP" call to action (no page), Save button (no favorites).

### Search
- [x] Keyword search works without any AI key; banner states results are keyword-based.
- [x] Filters, sort, pagination are server-side and URL-driven; invalid params fall back to defaults.
- [x] Loading skeleton, empty, error (page-level), unconfigured states.
- [ ] Semantic and hybrid search. *Not built (needs embeddings and a provider).*
- [ ] Client-compatibility filter. *Registry does not publish it; shown as "Not available".*
- [ ] Language, license, stars and popularity sort are empty until GitHub enrichment exists (language filter is disabled with an explanation).
- [ ] Cards have no "View details" link yet (detail pages not built); they link to the repository when one is listed.
- [ ] Debounced suggestions only match server names, not descriptions.
- [ ] Search history not built.

## Known limitations

- Registry sync has not run against the live registry; response-shape drift is possible. Invalid entries are skipped and logged, never stored.
- If the Registry returns several versions of one server without `isLatest`, later ones overwrite earlier ones.
- Delisting by absence is not implemented. Only an explicit `deleted` status from the registry soft-deletes a record.
- Category inference is rule-based, labelled *Inferred*, and its accuracy has not been evaluated.
- The rate limiter on `/api/suggest` is in-memory and per instance. Use a shared store for hard limits.
- The landing page is cached up to 5 minutes (`revalidate = 300`).
- `next lint` is deprecated in Next.js 16; migrate to the ESLint CLI before upgrading.
- shadcn components were written by hand in shadcn style (the shadcn CLI could not be reached); `cmdk` and Radix Dialog are used for the command palette and sheet.
