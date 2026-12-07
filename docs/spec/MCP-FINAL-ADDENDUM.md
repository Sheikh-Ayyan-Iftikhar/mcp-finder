# MCP DISCOVERY PLATFORM: FINAL SPECIFICATION ADDITIONS

Append after the master prompt, the approved Section 7, and `MCP-APPROVAL-ADDENDUM.md`. These additions do not change the approved architecture, UI/UX design system, or implementation sequence. They add behavior inside the existing structure (`features/ingestion`, `features/security`, `lib/registry`, `lib/github`, `lib/search`).

---

## 8. Registry synchronization

### 8.1 Incremental updates
- Store per-source sync state in `mcp_sources`: `last_successful_sync_at`, `last_attempt_at`, `cursor`, `etag`, `status`.
- Fetch only what changed, using whatever the source **documents**: a cursor or "updated since" parameter if the Registry API provides one, conditional requests (`If-None-Match`/ETag) for GitHub. Where a source offers no change filter, page through it and skip unchanged records by comparing a content hash (`source_hash`) to the stored one. Do not assume undocumented parameters exist; verify against the source's current documentation and note the result in `docs/`.
- Only changed records are re-validated, re-normalized and re-enriched.

### 8.2 Retry handling
- Retry transient failures (network errors, 429, 5xx) with exponential backoff plus jitter, capped attempts, and a per-run time budget. Honor `Retry-After`.
- Do not retry permanent failures (4xx other than 429, schema validation failures); record them and continue.
- Per-record failures never abort the whole run. Cap concurrency to respect source rate limits.
- Every run writes a sync log row: source, start/end, mode (full/incremental), counts (fetched, new, updated, unchanged, skipped, failed), error summaries. `/admin/sync` shows these.

### 8.3 Deduplication across sources
- Deterministic matching order: (1) registry canonical name, (2) normalized repository URL (lowercase host/owner/repo, strip `.git`, trailing slash, `www.`), (3) package identifier (registry + name). Fuzzy name matching may only **suggest** a merge to an admin; it never merges automatically.
- One canonical `mcps` row per identity; each source contributes a `mcp_sources` provenance record. When sources disagree on a field, follow a documented precedence (official Registry > GitHub metadata > community directories) and keep the losing values as provenance, not discarded.
- Merges are idempotent: running the same sync twice produces no changes.

### 8.4 Preserving valid data on failure
- Write each record in a transaction. Validate with Zod **before** touching existing rows; an invalid or partial payload never overwrites a previously valid record.
- A failed or empty response is never interpreted as "listing removed". Records are only flagged stale or delisted after a defined number of consecutive successful syncs where the source no longer returns them, and delisting is soft (`status`, not deletion).
- If a source fails entirely, the catalog keeps serving the last good data. The UI shows "Data last updated {time}" (from the approved provenance rules), and `/admin/sync` shows the failure.
- Record sync failures in the database; never swallow them silently.

---

## 9. Security analysis

### 9.1 What it is, and what it is not
The platform performs **automated static repository checks**. It is **not** a formal security audit, penetration test or code review, and the UI must say so wherever results appear.

- Absence of detected issues is never shown as "safe", "secure", "verified safe" or any equivalent. Allowed wording: "No issues detected by automated checks", always followed by the scope disclaimer.
- Star counts, popularity and verified-publisher status are never used as evidence of safety.
- Never execute, install or run an MCP server (or its dependencies' scripts) during analysis. Analysis reads metadata and source text only.

### 9.2 Required evidence on every result
Each finding and each "nothing found" result stores and displays:
- `analyzed_at` timestamp and analyzer version
- Which checks ran, and which could not run (with reason), e.g. "License: checked", "Dependency vulnerabilities: not checked (no lockfile found)"
- Evidence per finding: file path or URL, the matching snippet or field, and the rule that fired
- Data source for each check (GitHub API, package manifest, registry entry)
- Result states: Finding (with severity and evidence), Not detected, Could not check

### 9.3 Display rules
- Use the approved labels from Section 2F (Verified source, Recently maintained, Maintenance uncertain, Security information unavailable, Potential security concern) with icon + text.
- Fixed disclaimer on the Security tab: "Automated static checks only. This is not a security audit and does not guarantee this server is safe. Review the source before running third-party servers."
- Analysis older than a freshness threshold shows "Analysis may be outdated" and offers re-analysis through the existing queue (never inline in a page request).
- Findings from community reports or AI are labeled as such and never shown as verified.

---

## 10. Automated testing

### 10.1 Tooling
- **Vitest** for unit and integration tests, **Playwright** for end-to-end, **MSW** (or equivalent) for mocking HTTP in adapter tests. Use a dedicated test database (local Supabase or a throwaway schema) seeded by test fixtures, never the production database.
- Fixtures are clearly labeled test data, live under `tests/fixtures/`, and are never loaded outside the test environment (this keeps the "no fabricated listings" rule intact).
- Scripts: `test`, `test:unit`, `test:integration`, `test:e2e`, `typecheck`, `lint`, `build`; one `verify` script runs all in CI (GitHub Actions) on every pull request.

### 10.2 Unit tests: search and ranking
- Ranking math: weights (35/25/15/15/10) applied correctly; scores bounded; configurable weights respected; invalid config rejected.
- Tie-breaking and sort modes (relevance, popularity, freshness) are deterministic.
- Query parsing and URL param validation (invalid values fall back to defaults).
- Missing data ("Not available") is handled without NaN, crashes or silent zero-scoring surprises.
- Hybrid merge (keyword + semantic) and fallback selection logic.
- Capability matching never marks a capability "Supported" without evidence.
- Install config generators and their Zod schemas (valid output per client; refusal when metadata is missing).
- Dedup matching rules and URL normalization.

### 10.3 Integration tests: adapters
- **Registry adapter**: successful page, pagination, schema drift (unexpected or missing fields), empty response, malformed JSON, 429 with `Retry-After`, 5xx then success, permanent 4xx, timeout.
- **GitHub adapter**: ETag/304 handling, rate-limit exhaustion, 404 for deleted repo, archived repo, missing license, token absent (unauthenticated path), partial data.
- **Sync pipeline**: incremental run only touches changed records; a failed run leaves previous valid records intact; re-running is idempotent; cross-source duplicates merge to one canonical record with both provenance rows.
- Database: full-text and trigram queries, pagination correctness, RLS (users cannot read others' favorites or settings; non-admins blocked from admin data); API keys are never returned in any API response.

### 10.4 End-to-end tests (Playwright; desktop and a mobile viewport)
- **Search**: keyword query returns results; mode banner reads correctly; URL params restore the exact state on reload and back/forward; empty, loading and error states render.
- **Filters and sorting**: each filter and sort updates results and URL; "Include unknown" behaves as specified; pagination works server-side.
- **Comparison**: add 2-4 MCPs, remove one, enforce limits, handle fields that are "Not available", mobile horizontal scroll stays inside its container.
- **Favorites**: sign in, save, persist across reload, remove; signed-out users are prompted rather than hitting a dead button.
- **Installation configuration**: choose client, generated JSON validates, copy button works, env var table shown, placeholder secrets only, "Installation details not available" shown when metadata is missing.
- **Accessibility smoke**: automated axe scan on landing, search, detail and compare pages; keyboard-only run through search and copy.

### 10.5 Failure-mode tests: AI providers and keyword-only operation
- No AI provider configured: full search, filters, detail, compare and install all work; banner says results are keyword-based.
- Provider returns 401/429/5xx, times out, or returns malformed or empty output: search falls back to keyword and says so; no unhandled error; no secret in logs or responses.
- AI output referencing a tool, client or statistic not in the database is dropped or downgraded to "Uncertain" (test with a deliberately hallucinating mock provider).
- Embeddings missing or partially populated: semantic mode is not claimed; results still return.
- Recommendation and comparison summaries degrade to deterministic, data-only content when AI is unavailable.

---

## 11. `docs/CHECKLIST.md` additions (required before production readiness)

Add this section verbatim. Every item needs a checkmark, the date, and a link or command output showing how it was verified. Production is blocked while any item is unchecked.

```markdown
## Production Readiness Gates

### Sync and data integrity
- [ ] Incremental sync verified against each enabled source (only changed records processed)
- [ ] Retry/backoff verified for 429 and 5xx; permanent failures logged without aborting the run
- [ ] Cross-source deduplication verified; re-running a sync produces zero changes
- [ ] Failed sync leaves last valid records intact; "last updated" shown in UI; failure visible in /admin/sync
- [ ] No fabricated records anywhere in production data; test fixtures excluded from production builds

### Security analysis
- [ ] UI never presents "no issues detected" as proof of safety
- [ ] Scope disclaimer ("static checks, not a formal audit") present on every security view
- [ ] Every result shows analyzed_at, analyzer version, checks run / not run, and evidence
- [ ] Analysis never executes or installs an MCP server or its dependencies

### Automated tests (all passing in CI)
- [ ] Unit: search, ranking (weights, ties, sorts, missing data), query parsing, install generators, dedup rules
- [ ] Integration: Registry adapter (success, pagination, drift, 429, 5xx, timeout, malformed)
- [ ] Integration: GitHub adapter (ETag/304, rate limit, 404, archived, missing license, no token)
- [ ] Integration: sync pipeline idempotency and failure preservation; database RLS and API-key non-exposure
- [ ] E2E: search, filters/sort, comparison, favorites, installation configuration (desktop + mobile)
- [ ] E2E: keyword-only operation with no AI provider configured
- [ ] AI failure tests: 401/429/5xx/timeout/malformed output fall back to keyword with a visible notice
- [ ] Hallucination test: unsupported AI claims are dropped or marked Uncertain
- [ ] axe accessibility scans pass on landing, search, detail, compare

### Release hygiene
- [ ] `typecheck`, `lint`, `build` and `verify` pass on the release commit
- [ ] .env.example complete; no secrets in repo history or client bundles
- [ ] README documents known source limitations and unverified assumptions
```

---

## 12. Sequence note

The approved implementation order is unchanged: repository inspection, design-system setup, landing page, search experience, then the remaining pages, with the per-page gate. Add the relevant tests to each gate as that area is built (search and ranking tests with the search experience; adapter and sync tests when ingestion is built; the full end-to-end suite and Production Readiness Gates before any production deployment).
