# Roadmap / Issue Drafts (for GitHub)

GitHub MCP token in this environment could not create issues automatically (`Resource not accessible by personal access token`).
Use these drafts to open issues on: https://github.com/Sheikh-Ayyan-Iftikhar/mcp-finder/issues/new

## 1) Add GitHub enrichment for stars, language, license, and last commit
**Labels:** enhancement, data  
**Summary:** Show real GitHub metadata (stars, language, license, last commit, archived) with provenance and fetched time.  
**Notes:** No guessed values; handle rate limits/ETag; fail gracefully when no token.

## 2) Add catalog refresh automation
**Labels:** enhancement, automation  
**Summary:** Add `npm run refresh-catalog` to regenerate `public/catalog.json` from official MCP Registry (latest active only).  
**Notes:** No fabricated records; idempotent; document in README; optional GitHub Action.

## 3) Improve security analysis tab with real static checks (no execution)
**Labels:** enhancement, security  
**Summary:** Replace placeholder-only security panel with real static checks (repo/license/metadata presence etc.).  
**Notes:** Include analyzer version, analyzed_at, checks run/not run, evidence. Never execute servers. No "safe" claims.

## 4) Add Submit MCP page / contribution CTA
**Labels:** enhancement, ui  
**Summary:** Add `/submit` page linking to official MCP Registry submission flow and this repo's issue tracker.  
**Notes:** No dead buttons; honest messaging.

## 5) Add tests for local catalog/detail/compare/favorites
**Labels:** tests  
**Summary:** Add unit/E2E coverage for new local-catalog flows (detail, compare, favorites/localStorage, install copy).  
**Notes:** Include axe checks on new pages.

## 6) Cleanup lint warnings and UX/accessibility polish
**Labels:** chore, ui  
**Summary:** Fix unused-var warnings in `src/lib/catalog.ts`, improve mobile compare/detail UX, add footer contribute links.

## 7) Optional: semantic/hybrid search behind feature flag
**Labels:** enhancement, search  
**Summary:** Add semantic/hybrid mode only when embeddings/provider exist; keep keyword default/fallback.  
**Notes:** Must clearly label mode and never claim AI results when unavailable.

## 8) Optional: local export/import for favorites & compare lists
**Labels:** enhancement, ux  
**Summary:** Since app uses localStorage, add export/import JSON for saved servers and compare sets.
