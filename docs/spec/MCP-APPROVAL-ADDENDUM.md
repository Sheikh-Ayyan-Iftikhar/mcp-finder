# MCP DISCOVERY PLATFORM: UI/UX APPROVAL AND FINAL REFINEMENT

Paste this after the master prompt and the approved Section 7 (UI/UX Design System). It takes precedence wherever it is stricter.

## 0. Status

The Section 7 design system is **approved as written**. Keep the design direction, tokens, component choices, responsive strategy, typography, motion rules and accessibility requirements. Do not redesign, re-theme or regenerate the design system (no `--force`). Do not change the architecture (Next.js App Router, Supabase, Zod, Route Handlers) without a concrete technical reason, stated in writing before the change.

## 1. Data integrity

1. Never display fabricated MCP records. If the database is empty, show a "Catalog is syncing" state, not placeholders.
2. Never invent GitHub stars, commit dates, ratings, compatibility or tool lists.
3. Every displayed field carries one of three provenance states, stored per field (`value`, `provenance`, `source`, `fetched_at`):
   - **Verified**: taken directly from a source (registry record, GitHub API, package manifest, README).
   - **Inferred**: derived by us or by AI (for example a category guessed from the description). Shown with an "Inferred" badge and a tooltip explaining how.
   - **Not available**: no source provides it. Render the literal text "Not available", never a dash, zero or guess.
4. Show the source where it matters (detail page, install tab, trust panel, recommendation reasons): "Source: Official MCP Registry, fetched 2 days ago". Search result cards show a compact source icon with tooltip.
5. AI-generated text is never styled or labeled as verified. It sits in a clearly marked "AI summary" block.
6. Stale data: show `fetched_at`, and mark listings past the freshness threshold as "Data may be outdated".

## 2. Search experience

1. **Works with no AI key.** Search must be fully functional on a fresh deployment with only the database.
2. Three modes, selected automatically and reported to the user:
   - **Keyword**: Postgres full-text search (`tsvector` + trigram for typos) always available.
   - **Semantic**: used only when embeddings exist for the catalog and a provider is configured.
   - **Hybrid**: semantic plus keyword merged (for example reciprocal rank fusion) when both are available.
3. A visible mode indicator above results: "Keyword results. AI search is off because no AI provider is configured" or "Semantic + keyword results". If AI fails mid-request, fall back to keyword and say so; never silently.
4. **URL is the source of truth** for search state. Suggested params: `q`, `category`, `language`, `client`, `transport`, `license`, `sort` (`relevance` | `popularity` | `freshness`), `page`, `mode`. Back/forward, refresh and shared links must reproduce the same results. Validate params with Zod and fall back to defaults on invalid values.
5. Debounce typing (200-300ms) for suggestions; push to the URL on submit or after the debounce, using `router.replace` to avoid history spam while typing.
6. States, all designed and tested:
   - **Loading**: skeletons sized to final cards.
   - **Empty**: what was searched, active filters with one-click clear, broader-term suggestions, link to Submit.
   - **Error**: plain-language message, retry button, keyword fallback if only the AI layer failed.
   - **Partial**: if some filters have no data for many records ("compatibility not available"), say so rather than excluding records silently.
7. Filtering on a field with "Not available" values: offer an "Include unknown" toggle (default on), so missing data does not hide a listing.

## 3. Recommendation transparency

Every recommendation (AI or rule-based) renders a structured block with these parts, built from stored data:

| Part | Content | Rule |
|---|---|---|
| Why it matches | 1-2 sentences tied to the user's request | If AI-written, labeled "AI explanation" |
| Capabilities | Checklist of each requested capability: Supported (with evidence), Missing, or Uncertain | "Supported" requires a cited tool name or doc line; otherwise "Uncertain" |
| Compatibility | Clients and transports with evidence link | Not listed in sources means "Not available", not "incompatible" and not "compatible" |
| Maintenance | Last commit, last release, archived flag, license | From GitHub API; show fetch time |
| Documentation | Links to repo, docs, registry entry | Only URLs that exist in source data |
| Score breakdown | Requirement 35 / Capabilities 25 / Maintenance 15 / Compatibility 15 / Setup 10 | Weights read from config; show per-factor values |

Validate AI output against the database before display: any claimed tool, client or stat not present in stored data is dropped or downgraded to "Uncertain". Unsupported claims are never shown as verified.

## 4. Installation assistant

1. Configs are generated **only from verified metadata** (registry `packages`/`remotes` entries, package manifests, documented README snippets). If the needed fields are missing, show "Installation details not available" with a link to the repository, not a guessed command.
2. Client-specific templates (Claude Desktop, Claude Code, Cursor, VS Code, others only if documentation is reliable) live in `lib/install/templates/`, each with its own schema, target file path and OS notes.
3. **Validate** every generated config: build it as an object, check it with a Zod schema for that client, then serialize. Show a green "Valid JSON" indicator; if validation fails, show the error and do not offer copy.
4. Copy-to-clipboard with accessible success feedback (`aria-live`) and a fallback when the Clipboard API is unavailable.
5. Environment variables: table of name, purpose, required or optional, source (verified from metadata vs. inferred). Use placeholders like `YOUR_API_KEY_HERE`. Never prefill, store or log user secrets; never include real keys in URLs or analytics.
6. **Never automatically execute** a discovered MCP server, during discovery, security analysis or installation. The assistant only displays text for the user to run themselves. Add a plain notice: "Review the source before running third-party servers."
7. Troubleshooting section per client, using documented, common issues only.

## 5. Performance

- Server-side pagination (cursor or keyset for large lists; `limit`/`offset` only where simple), page size 12-24. Never fetch the full catalog to the client.
- Database: indexes for slug, category, language, `tsvector` (GIN), trigram, and `pgvector` (HNSW or IVFFlat); select only needed columns; avoid N+1 by joining or batching; check slow queries with `EXPLAIN`.
- Cache external metadata (registry, GitHub) in the database with `fetched_at` and TTL; use ETags or conditional requests for GitHub; respect rate limits and back off. Use Next.js caching (`revalidate`/tags) for catalog pages and invalidate after sync.
- Server Components by default; client components only for the search box, filters, save button and copy button. Suspense around slow sections; lazy-load below-the-fold content and heavy widgets with dynamic import.

## 6. Implementation rules and order

1. **Step 1 (before any code)**: inspect the existing repository (framework, dependencies, routes, components, DB config, working features) and report what exists. Do not overwrite working code.
2. **Order**: (a) design-system setup: tokens, fonts, Tailwind/shadcn config, base components, layout shell; (b) landing page; (c) search experience (`/search` plus `/explore` sharing the same query layer); only then detail, compare, install, user and admin pages.
3. **Gate per page**: do not start the next page until the current one has real working interactions (no dead buttons), responsive behavior at 375/768/1024/1440, loading, empty, error and success states, and passes the accessibility checklist in 7.9. Run type check, lint and build at each gate and fix failures.
4. No static placeholders standing in for functionality. If an integration needs credentials or is unreachable, build a clean adapter, document the limitation in the README, and show an honest state in the UI.
5. Keep a running checklist file (`docs/CHECKLIST.md`) and update it at each gate with what was verified and how.

## 7. Open items to confirm before coding

- Supabase project URL and keys available as environment variables (list in `.env.example`, never committed).
- GitHub token for enrichment (optional, raises rate limits).
- Whether an AI provider key exists for development; if not, build and verify the keyword path first, and the semantic path behind a feature flag.
